"""Read the loopback debugging port from a fresh Chromium profile."""
import time


def wait_for_port(profile, process, timeout):
    # Chromium can create the file before writing the port and browser path.
    # A bare prefix of the digits could name a different local process.
    path = profile / 'DevToolsActivePort'
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError('Sandboxed Chromium exited before publishing its port')
        try:
            port, newline, _ = path.read_text().partition('\n')
        except FileNotFoundError:
            newline = ''
        if newline:
            if not (port.isascii() and port.isdecimal() and 1 <= int(port) <= 65535):
                raise RuntimeError('Invalid Chromium debugging port')
            return port
        time.sleep(.1)
    raise TimeoutError('Sandboxed Chromium did not publish its port')
