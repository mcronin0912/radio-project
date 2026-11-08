"""AirPlay bridge for the Radio Project Mac app.

Electron's main process runs this script and talks to it over stdin/stdout
(one JSON object per line). It finds AirPlay speakers on the network with
pyatv and streams the current station to the chosen one:

    station URL --ffmpeg--> MP3 on a pipe --pyatv (RAOP)--> HomePod / Apple TV

ffmpeg handles every station format (MP3, AAC, HLS); pyatv handles the AirPlay
side, including HomePods.

Commands (stdin):
    {"cmd": "scan"}
    {"cmd": "play", "id": "<identifier>", "url": "...", "title": "...", "volume": 0.8}
    {"cmd": "stop"}
    {"cmd": "volume", "value": 0.5}
Events (stdout):
    {"event": "devices", "devices": [{"id": "...", "name": "...", "model": "..."}]}
    {"event": "playing", "id": "..."}
    {"event": "stopped"}
    {"event": "error", "message": "..."}
"""

import asyncio
import json
import logging
import shutil
import socket
import subprocess
import sys

import pyatv
from pyatv.const import Protocol
from pyatv.support.metadata import MediaMetadata

# pyatv logs a harmless traceback when it can't read tags from a live stream.
logging.basicConfig(level=logging.CRITICAL)

SCAN_INTERVAL = 30


def emit(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


def this_mac_name():
    name = socket.gethostname().split(".")[0]
    return name.replace("-", " ").lower()


class Bridge:
    def __init__(self):
        self.loop = asyncio.get_event_loop()
        self.configs = {}  # identifier -> pyatv config
        self.session = None  # current playback task
        self.atv = None
        self.ffmpeg = None
        self.current_id = None
        self.volume = 1.0
        self.ffmpeg_path = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"

    async def scan(self):
        try:
            found = await pyatv.scan(self.loop, timeout=4, protocol=Protocol.RAOP)
        except Exception as exc:  # noqa: BLE001
            emit({"event": "error", "message": f"Scan failed: {exc}"})
            return
        me = this_mac_name()
        devices = []
        for conf in found:
            model = conf.device_info.model_str if conf.device_info else ""
            # Skip this Mac's own AirPlay receiver.
            if model.startswith("Mac") or conf.name.replace("’", "'").lower().startswith(me):
                continue
            self.configs[conf.identifier] = conf
            devices.append({"id": conf.identifier, "name": conf.name, "model": model})
        devices.sort(key=lambda d: d["name"].lower())
        emit({"event": "devices", "devices": devices})

    async def scan_forever(self):
        while True:
            await self.scan()
            await asyncio.sleep(SCAN_INTERVAL)

    async def stop(self, notify=True):
        task, self.session = self.session, None
        if task and not task.done():
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):  # noqa: BLE001
                pass
        await self._teardown()
        self.current_id = None
        if notify:
            emit({"event": "stopped"})

    async def _teardown(self):
        proc, self.ffmpeg = self.ffmpeg, None
        if proc and proc.poll() is None:
            proc.kill()
            try:
                proc.wait(timeout=2)
            except Exception:  # noqa: BLE001
                pass
        atv, self.atv = self.atv, None
        if atv:
            try:
                atv.close()
            except Exception:  # noqa: BLE001
                pass

    async def play(self, device_id, url, title, volume):
        await self.stop(notify=False)
        self.volume = volume
        self.current_id = device_id
        self.session = asyncio.ensure_future(self._run(device_id, url, title))

    async def _run(self, device_id, url, title):
        attempt = 0
        while self.current_id == device_id:
            try:
                conf = self.configs.get(device_id)
                if conf is None:
                    await self.scan()
                    conf = self.configs.get(device_id)
                if conf is None:
                    raise RuntimeError("Speaker not found on the network")

                # A plain blocking pipe: pyatv's decoder fails to start on an
                # asyncio StreamReader that has no data yet.
                self.ffmpeg = subprocess.Popen(
                    [self.ffmpeg_path, "-hide_banner", "-loglevel", "error",
                    "-reconnect", "1", "-reconnect_streamed", "1",
                    "-reconnect_delay_max", "5",
                    "-i", url, "-vn", "-ac", "2", "-ar", "44100",
                    "-f", "mp3", "-b:a", "256k", "-"],
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.DEVNULL,
                )
                self.atv = await pyatv.connect(conf, self.loop, protocol=Protocol.RAOP)
                try:
                    await self.atv.audio.set_volume(self.volume * 100)
                except Exception:  # noqa: BLE001
                    pass
                emit({"event": "playing", "id": device_id})
                attempt = 0
                await self.atv.stream.stream_file(
                    self.ffmpeg.stdout,
                    metadata=MediaMetadata(title=title or "Radio Project", artist="Radio Project"),
                )
                # The live stream ended; reconnect below.
                print("[airplay] stream ended, reconnecting", file=sys.stderr, flush=True)
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                print(f"[airplay] stream error: {exc!r}", file=sys.stderr, flush=True)
                attempt += 1
                if attempt >= 3:
                    emit({"event": "error", "message": str(exc) or exc.__class__.__name__})
                    await self._teardown()
                    self.current_id = None
                    return
            await self._teardown()
            await asyncio.sleep(min(2 * attempt + 1, 10))

    async def set_volume(self, value):
        self.volume = max(0.0, min(1.0, value))
        if self.atv:
            try:
                await self.atv.audio.set_volume(self.volume * 100)
            except Exception:  # noqa: BLE001
                pass

    async def handle(self, msg):
        cmd = msg.get("cmd")
        if cmd == "scan":
            await self.scan()
        elif cmd == "play":
            await self.play(
                str(msg.get("id", "")),
                str(msg.get("url", "")),
                str(msg.get("title", "")),
                float(msg.get("volume", 1.0)),
            )
        elif cmd == "stop":
            await self.stop()
        elif cmd == "volume":
            await self.set_volume(float(msg.get("value", 1.0)))


async def main():
    bridge = Bridge()
    if not shutil.which(bridge.ffmpeg_path):
        emit({"event": "error", "message": "ffmpeg not found (brew install ffmpeg)"})

    reader = asyncio.StreamReader()
    await bridge.loop.connect_read_pipe(
        lambda: asyncio.StreamReaderProtocol(reader), sys.stdin
    )
    scanner = asyncio.ensure_future(bridge.scan_forever())
    while True:
        line = await reader.readline()
        if not line:
            break  # Electron went away
        try:
            msg = json.loads(line)
        except ValueError:
            continue
        try:
            await bridge.handle(msg)
        except Exception as exc:  # noqa: BLE001
            emit({"event": "error", "message": str(exc)})
    scanner.cancel()
    await bridge.stop(notify=False)


if __name__ == "__main__":
    asyncio.get_event_loop().run_until_complete(main())
