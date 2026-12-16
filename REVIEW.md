# Project review — LSF AI (tested December 2026)

## Verdict
The website is complete and works: 9 pages, dictionary with real videos, translator with videos, consent-based collection page, documentation of data and licences. **Two things were broken or misleading and are now fixed.** The one thing that does **not** work yet is word recognition: that is the real AI work still ahead of you (see "What to learn from this").

## What was tested (headless Chromium, local server, fake camera fed with real sign videos)
| Test | Result |
|---|---|
| All 9 pages load, no JavaScript errors, no missing local file | OK (only Google Fonts fails in my sandbox: no internet) |
| Dictionary: 1 119 entries, search, empty state, detail panel with video playing | OK |
| Translator "Texte → LSF": words matched to real videos, unknown words flagged | OK |
| Camera opens and the video plays | OK |
| MediaPipe hand tracking loads | **Was broken, now fixed** |
| Word recognition accuracy | **Fails** (see below) |
| Not tested | Real webcam with a real signer, text-to-speech, clipboard, the online Elix API (no internet in my sandbox), mobile layout |

## Bugs fixed
1. `js/lsf-hands.js`: the MediaPipe module was requested at `js/js/mediapipe-wasm/vision_bundle.mjs` (404), then silently fell back to a CDN. Offline, the real recognition never started and the page stayed in simulation. Fixed with `new URL(..., document.baseURI)`.
2. Misleading confidence: the "confidence" of a word was the raw cosine similarity between two hand-pose vectors. It is almost always 0.7–0.95 for any two hands, so it looked like "88 %" for wrong words. It is now capped at 85 %, requires ≥ 0.90 similarity and a margin over the 2nd candidate, and a result must be stable on 5 of the last 8 frames, otherwise the site shows "Signe incertain". Word results are labelled "Expérimental · 1 exemple par mot".

## Measured recognition (crude, indicative — not a rigorous benchmark)
I used a sign video as the fake webcam and sampled the page output 16 times per word.
- Before the fix: wrong words with high confidence (e.g. "manger 96 %", letter "Z 100 %" on a moving hand).
- After the fix: **0 correct frames out of 16 on 10 videos**, including the 8 reference videos the kNN was built from, and 0/16 on two videos from other signers (bonjour from Elix, école from Éducation nationale). It now says "Signe incertain" instead of guessing.
- Why: each word has **one** reference example, stored as the *average* hand pose of the whole sign, and it is compared with the average of the last 6 frames. A sign is a movement over time; an average pose cannot capture it. Moving hands also trigger the alphabet model (fingerspelling letters), which is only meant for still handshapes.
- The "93 %" figure for the alphabet model is the model author's published number (CodeEliott/lsf-alphabet). I did not verify it, and your demo should say "reported by the authors".

## Licence and ethics flags (check before you publish anything)
- `videos/` (1 140 files) come from the Hugging Face dataset LSF_data, labelled MIT. The clips originate from third parties (Éducation nationale, Laura Jauvert, Elix). A dataset's MIT label does not automatically give the original creators' rights. For a university thesis kept on your own machine this is low risk; do **not** put the videos on a public website without written permission (ask Signes de Sens / the creators), and keep the credits in `LICENCES.md`.
- MEDIAPI-SKEL is CC BY-NC 4.0: research and teaching only, no commercial use.
- Keep the project honest in the oral defence: word recognition is experimental, the training data is tiny, and nothing here is validated by Deaf signers.

## What to learn from this (suggested reading order)
1. `js/lsf-service.js` — the single place that decides real vs simulated output.
2. `js/lsf-hands.js` — MediaPipe → 21 landmarks → features → alphabet model + kNN. Read `analyser()` first.
3. `js/reconnaissance.js` — how predictions are displayed and how "uncertain" works.
4. `scripts/build_mots_reference.py` — how the weak word references were built.
5. `entrainement/entrainer_modele.ipynb` — the training notebook you will extend.
6. `tests/` — the scripts used for this review (run with `pip install playwright` and a local server).

## The real AI work to do next
1. Replace "one average vector per word" with **sequences**: extract landmarks for every frame (`entrainement/extraire_landmarks.py`), cut windows of about 30 frames, and train a 1D-CNN or LSTM.
2. Get many examples per sign: MEDIAPI-SKEL (landmarks already extracted), your own consented recordings via the Collecte page, and the LSFB isolated-sign set (Belgian sign language, label it as such).
3. **Split by signer**, never by frame, and report accuracy, confusion matrix and the kNN → MLP → LSTM comparison. Do not evaluate on the training videos (that is why my test above is only a sanity check).
4. Calibrate confidence (softmax temperature or a validation-set threshold) before showing a percentage.
5. Export the model to the browser (ONNX or TF.js) and plug it into `lsf-hands.js` in place of the kNN.

## Run
`python3 -m http.server 8000` in this folder, then open http://localhost:8000 (the camera and MediaPipe need http, not `file://`).


---
## Update — real collection, ECC security, personal recognition (tested)

**Why "papa" was never recognised:** the recogniser only knew 26 letters + 28 reference words; "papa" was not among them, so it returned something else. `collecte.html` also claimed to save "coordinates only" but stored nothing (it only incremented a counter). Both are fixed.

What was added and tested (headless Chromium, fake camera fed with the `papa` and `merci` sign videos):
| Test | Result |
|---|---|
| Collecte records real landmarks | 3 takes stored (16–20 frames each); a take with too few hand frames is rejected |
| Stored data is encrypted | IndexedDB holds only ciphertext (`ECDH-P256+HKDF-SHA256+AES-256-GCM`), no plaintext coordinates; local decryption works |
| ECDSA signature on the export | valid; a tampered export is rejected |
| Personal recognition (3 takes of papa, then the same sign again) | 14 of 89 analysed frames output "papa" with the "Personnel" badge; no wrong confident word |
| Different sign (merci) | 0 frames output "papa" (5 frames output the letter J, alphabet-model noise); the rest "Signe incertain" |
| HTTPS ECC server | TLS 1.2 `ECDHE-ECDSA-AES256-GCM-SHA384`, TLS 1.3 `AES_256_GCM`; certificate ECDSA P-256; CSP does not break the camera or MediaPipe |

**Honest limits**
- The personal test re-uses one video of one signer, so it is optimistic: a real person, a new session, other lighting or another signer will lower recall. Record 5–10 takes in the conditions you will demo in.
- Per-frame recall is modest (16 %) because the headless test runs at about 6 frames/s and the clip loops, so the sign is only fully in view part of the time. Test with a real webcam.
- DTW template matching recognises only what you recorded. It is a few-shot baseline, not a trained model: compare it with an LSTM/1D-CNN trained on many takes for your report.
- "ECC" here means: P-256 elliptic-curve key agreement and signatures in WebCrypto (data at rest) and an ECDSA TLS certificate (data in transit). It protects stored takes against other scripts or file theft; it does not protect against someone who already controls your browser session.
- Hundreds of words: the dictionary already has 1 119 entries and 1 140 videos, but **recognising** hundreds of words needs many takes per word. That is a data-collection problem (Collecte page, MEDIAPI-SKEL, LSFB-ISOL), not a coding one.

---
## Update — can Reconnaissance learn directly from the dictionary videos? (tested: NO)
Landmarks were extracted from 189 of the 614 planned videos (all words that exist in two collections first), then every method was tested **across signers** (templates from one signer's video, query = another signer's video of the same word, 144 candidate words, 43 queries):
| Method | Top-1 | Top-5 |
|---|---|---|
| DTW on wrist-normalised landmarks | 2/43 (5 %) | 2/43 (5 %) |
| DTW on rotation-invariant pairwise distances | 1/43 (2 %) | 7/43 (16 %) |
| + mirror (left/right hand) | 2/43 (5 %) | 4–7/43 (9–16 %) |
| Hand-shape only | 1/43 (2 %) | 7/43 (16 %) |
| Neural network (MLP) trained on 21 744 augmented samples (rotation, scale, speed, mirror, noise) | 2/43 (5 %) | 7/43 (16 %) |
Chance is 0.7 % top-1 / 3.5 % top-5. Conclusion: one video per word from one signer cannot teach a model to recognise a **different** signer. This is a data limit (1 example, 1 signer per word), not a bug. Scripts: `tests/eval_*.py`, `tests/extract_landmarks_from_videos.py`.

**What works instead — built-in takes:** record takes in Collecte (copying the dictionary video), export "en clair", save as `data/prises-integrees.json`. Reconnaissance loads this file at every start for everyone, with nothing recorded locally (tested in a fresh browser: papa → papa, merci → merci). More signers in that file = better generalisation.
