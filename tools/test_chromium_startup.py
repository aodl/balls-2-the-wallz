import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from chromium_startup import wait_for_port


class ChromiumStartup(unittest.TestCase):
    @patch('chromium_startup.time.sleep')
    @patch.object(Path, 'read_text')
    def test_wait_for_complete_first_line(self, read, sleep):
        process = Mock()
        process.poll.return_value = None
        read.side_effect = [FileNotFoundError(), '', '32', '32145\n/devtools/browser/session']
        self.assertEqual(wait_for_port(Path('profile'), process, 20), '32145')
        self.assertEqual(sleep.call_count, 3)

    @patch.object(Path, 'read_text')
    def test_exited_timeout_and_invalid_port(self, read):
        process = Mock()
        process.poll.return_value = 1
        with self.assertRaises(RuntimeError):
            wait_for_port(Path('profile'), process, 20)
        process.poll.return_value = None
        with self.assertRaises(TimeoutError):
            wait_for_port(Path('profile'), process, 0)
        read.assert_not_called()
        for value in ['0', '65536', '80/other']:
            read.return_value = value + '\n'
            with self.assertRaises(RuntimeError):
                wait_for_port(Path('profile'), process, 20)
