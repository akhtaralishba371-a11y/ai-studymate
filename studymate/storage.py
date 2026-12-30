"""Atomic JSON persistence with thread and process locks and revision checks."""

from contextlib import contextmanager
from copy import deepcopy
import json
import os
from pathlib import Path
import shutil
import tempfile
from threading import RLock

from .validation import normalize_workspace


class StorageError(Exception):
    pass


class ConflictError(Exception):
    def __init__(self, snapshot):
        self.snapshot = snapshot


class JsonStore:
    def __init__(self, directory, seed_factory):
        self.directory = Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True)
        self.file = self.directory / "workspace.json"
        self.lock_file = self.directory / ".workspace.lock"
        self.thread_lock = RLock()
        with self.lock():
            if not self.file.exists():
                self._write({"version": 1, "revision": 1, "data": normalize_workspace(seed_factory())})

    @contextmanager
    def lock(self):
        with self.thread_lock:
            with open(self.lock_file, "a+b") as handle:
                handle.seek(0, os.SEEK_END)
                if handle.tell() == 0:
                    handle.write(b"0")
                    handle.flush()
                handle.seek(0)
                if os.name == "nt":
                    import msvcrt
                    msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK, 1)
                else:
                    import fcntl
                    fcntl.flock(handle.fileno(), fcntl.LOCK_EX)
                try:
                    yield
                finally:
                    handle.seek(0)
                    if os.name == "nt":
                        msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
                    else:
                        fcntl.flock(handle.fileno(), fcntl.LOCK_UN)

    def _read(self):
        try:
            with self.file.open(encoding="utf-8") as handle:
                envelope = json.load(handle)
            if envelope.get("version") != 1 or type(envelope.get("revision")) is not int or envelope["revision"] < 1:
                raise ValueError("Invalid workspace header")
            envelope["data"] = normalize_workspace(envelope["data"])
            return envelope
        except Exception as error:
            raise StorageError("The saved workspace could not be read. Keep the data folder and restore workspace.json from your backup; your data has not been reset.") from error

    def _write(self, envelope):
        temp_path = None
        try:
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=self.directory, suffix=".tmp", delete=False) as handle:
                temp_path = handle.name
                json.dump(envelope, handle, ensure_ascii=False, indent=2, allow_nan=False)
                handle.write("\n")
                handle.flush()
                os.fsync(handle.fileno())
            if self.file.exists():
                shutil.copy2(self.file, self.directory / "workspace.backup.json")
            os.replace(temp_path, self.file)
        except OSError as error:
            raise StorageError("The workspace could not be saved. Check available disk space and folder permissions.") from error
        finally:
            if temp_path and os.path.exists(temp_path):
                os.unlink(temp_path)

    def read(self):
        with self.lock():
            return deepcopy(self._read())

    def mutate(self, operation, expected_revision=None):
        with self.lock():
            current = self._read()
            if expected_revision is not None and expected_revision != current["revision"]:
                raise ConflictError(current)
            candidate = deepcopy(current["data"])
            result = operation(candidate)
            candidate = normalize_workspace(candidate)
            envelope = {"version": 1, "revision": current["revision"] + 1, "data": candidate}
            self._write(envelope)
            return deepcopy(envelope), deepcopy(result)
