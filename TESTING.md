# v2.1.1 testing

Passed in the packaging environment:

- `node tests/test_api.cjs`
- `node tests/test_direct_gemini.cjs`
- `node tests/test_ocr.cjs`
- `python tests/test_build.py`
- `python tests/test_ui.py` (requires Python Playwright and Chromium; set CHROMIUM_PATH if different)

The UI test uses real Chromium rendering and clicks on the actual app scripts, with a simulated IndexedDB store, no external network, and a blank-document test harness. It is not an end-to-end live deployment test. Real Gemini/OCR services and live persistent browser data still require verification. See V2.1-FIX.md for exact tested behaviors and manual deployment instructions.
