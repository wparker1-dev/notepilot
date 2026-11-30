import os
import re
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class BuildTests(unittest.TestCase):
    def test_missing_key_fails_closed(self):
        with tempfile.TemporaryDirectory() as d:
            env = os.environ.copy()
            env.pop('NOTEPILOT_GEMINI_API_KEY', None)
            result = subprocess.run([sys.executable, str(ROOT / 'tools/build_site.py'), d], env=env, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Missing NOTEPILOT_GEMINI_API_KEY', result.stderr)
            self.assertFalse((pathlib.Path(d) / 'config.js').exists())

    def test_key_is_only_in_build(self):
        test_key = 'SIMULATED_TEST_KEY_123456'
        with tempfile.TemporaryDirectory() as d:
            env = os.environ.copy()
            env['NOTEPILOT_GEMINI_API_KEY'] = test_key
            result = subprocess.run([sys.executable, str(ROOT / 'tools/build_site.py'), d], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertNotIn(test_key, result.stdout + result.stderr)
            self.assertIn('geminiApiKey', (pathlib.Path(d) / 'config.js').read_text())
            self.assertIn(test_key, (pathlib.Path(d) / 'config.js').read_text())
            self.assertNotIn(test_key, (ROOT / 'config.js').read_text())
            self.assertTrue((pathlib.Path(d) / 'index.html').exists())
            self.assertTrue((pathlib.Path(d) / '.nojekyll').exists())
            self.assertTrue((pathlib.Path(d) / 'static/ocr.js').exists())
            self.assertTrue((pathlib.Path(d) / 'static/gemini_direct.js').exists())
            html=(pathlib.Path(d) / 'index.html').read_text()
            refs=re.findall(r'(?:src|href)="\./(assets/[^"]+)"',html)
            self.assertEqual(len(refs),6)
            self.assertEqual(len({ref.split('/')[1] for ref in refs}),1)
            for ref in refs: self.assertTrue((pathlib.Path(d) / ref).is_file(),ref)
            self.assertIn('v2.1.1',html)
            self.assertIn(test_key,(pathlib.Path(d) / next(ref for ref in refs if ref.endswith('/config.js'))).read_text())

if __name__ == '__main__':
    unittest.main()
