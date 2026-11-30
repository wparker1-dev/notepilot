# NotePilot V2

Browser-based study workspace, hosted on GitHub Pages. This upgrade uses the previous shared Gemini + OCR release and the AI-key-removal patch. It does not require Cloudflare, Node.js, or a local server for visitors.

## New features
- 37 cosmetics (10 workspace themes, 9 emoji avatars, 7 study-card skins, 6 avatar frames, 5 profile titles). Buy with earned coins, equip each category independently; five starting items are free. Existing coin balances, theme ownership and study sets remain in the same IndexedDB database.
- Daily study streak (one credited day when an item is marked known or needs review; not a calendar notification), per-class study progress, class folder assignment/filter/move, weak-item review shortcut.
- Target 3–30 items (AI may return fewer); optional all-sections rule-based flashcards; four AI difficulty settings, including source-supported application/calculation prompts.
- OCR preview and text corrections: a referenced source is locked, but a corrected copy can be made; the original citations stay valid. Corrected copies use text sections rather than original page labels.
- Tab-separated flashcard import/export, compatible with Quizlet-style term/definition exports. Sharing TSV transfers questions and answers, not original source citations; full workspace backups transfer notes, study sets, profile and cosmetics manually. No account-based synchronization or notifications.
- Focus mode hides reward navigation, avatar and reward toasts; mobile-friendly layout changes. Existing AI chat, study material editing/undo and OCR preserved.

## Install (Windows PowerShell)
1. On the live site, open Rewards shop and download a workspace backup. Keep it somewhere private.
2. Extract the ZIP. The folder containing `Install-NotePilot-V2.ps1` should be `C:\Users\willi\Downloads\NotePilot_V2`. If Windows nests the folder, adjust the path.
3. Check the existing GitHub Actions secret `NOTEPILOT_GEMINI_API_KEY` in https://github.com/wparker1-dev/notepilot/settings/secrets/actions. If missing, add a fresh disposable free-tier key. Do not enter a key into config.js.
4. Open PowerShell, then run:

```powershell
cd "C:\Users\willi\Downloads\NotePilot_V2"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-NotePilot-V2.ps1
```

The script checks for a clean, synchronized main branch, copies only known app/workflow/test files, and stages them. If it stops, read the error; do not force-push or reset. It does not touch the `.git` directory or the browser's data. If the repository is elsewhere, pass `-Repo "C:\path\to\repo"`.

5. In the original repository run:

```powershell
cd "C:\Users\willi\Downloads\NotePilot_GitHub_Pages_Ready\NotePilot_GitHub_Pages"
git status
git commit -m "NotePilot V2 - cosmetics and study improvements"
git push origin main
```

6. Check https://github.com/wparker1-dev/notepilot/actions for a successful deploy. Visit https://wparker1-dev.github.io/notepilot/ and hard-refresh (Ctrl+Shift+R).

## AI and security
The previous no-Cloudflare architecture is retained: Actions reads the existing secret and builds public config.js. Visitors need no key. The published key is extractable by anyone and Google may block exposed keys. Use a disposable project-specific key without paid billing and revoke it after the demonstration. Do not share sensitive notes with the free API. Model selection is unchanged from the prior release. Actual model availability, quota and API behavior depend on Google. No live key is included here.

## Checks after deployment
- Load sample notes, assign a class, generate a 5-item rule-based or Gemini set (turn off all-sections mode for a fixed-size rule-based set).
- Mark items known, check +5 coins per newly mastered item, buy Night Owl at 25 coins, equip a different frame and card skin when affordable, reload.
- Check class filter, weak-area review, streak, focus mode, TSV import/export and OCR preview/corrections.
- Try Gemini generation, chat and revision; verify citations and output. Try a phone-width browser. If an issue occurs, report the error and GitHub Actions run.

## Tests
Run `node tests/test_api.cjs`, `node tests/test_direct_gemini.cjs`, `node tests/test_ocr.cjs`, and `python tests/test_build.py` from the project root (only for developer tests; not required for deployment). See TESTING.md for scope.
