# Store launch kit (Google Play first, App Store later)

Everything to copy into Google Play Console. The app side (privacy page, terms page, report and
hide in chat, delete my data, permissions) is already built — see the end of this file.

## 1. Links the stores ask for

| What | Link |
|---|---|
| Privacy policy | https://outrank-g6mn.onrender.com/privacy |
| Terms of use | https://outrank-g6mn.onrender.com/terms |
| Delete data (web) | The app: Profile → Delete my data. The privacy page explains it. |
| Support email | Set `SUPPORT_EMAIL` on Render — it then shows in the app and on both pages. |

## 2. Store listing

**App name:** Outrank – أوت رانك  (max 30 characters)

### Arabic (default)

**وصف قصير (80 حرفًا كحد أقصى):**
خمّن أعلى 12 إجابة مع أصدقائك! لعبة ترتيب جماعية بالعربي، صوت ودردشة وبطاقات قوة.

**الوصف الكامل:**
أوت رانك لعبة تحدٍّ جماعية: لكل سؤال 12 إجابة مرتبة، وعليك أن تخمن أعلاها!

• أسئلة مثل «أكثر 12 دولة مساحة» و«أكثر 12 شيئًا ينساه الناس عند مغادرة المنزل»
• الإجابات من 1 إلى 10 تربحك نقاطًا… أما 11 و12 فهي فخ!
• بطاقات قوة: الوايلد يضاعف نقاطك، والستريك يمنحك إجابة إضافية، وسكّر يُسكت لاعبًا
• العب على جوال واحد في الجلسة، أو كل لاعب من جواله برمز الغرفة أو رمز QR
• محادثة صوتية ودردشة وتفاعلات داخل اللعبة
• اعرض اللعبة على التلفاز أو شاشة اللابتوب
• سؤال اليوم: تحدٍّ يومي جديد
• أكثر من 450 سؤالًا في التاريخ والجغرافيا والطبيعة والمجتمع والدين وغيرها، بالعربية والإنجليزية

بدون إعلانات، والحساب اختياري. اكتب اسمك وابدأ اللعب!

### English

**Short description (max 80):**
Guess the top 12 answers with friends! A party ranking game with voice and chat.

**Full description:**
Outrank is a party game: every question has 12 ranked answers, and you race to name the top ones!

• Questions like "The 12 largest countries" or "The 12 things people forget when leaving home"
• Answers 1 to 10 score points… but 11 and 12 are traps!
• Power cards: Wild multiplies your points, Streak gives you an extra answer, Zip It silences a player
• Play on one phone in the room, or each on their own phone with a room code or QR code
• Voice chat, text chat and reactions inside the game
• Show the game on a TV or laptop screen
• Daily question: a new challenge every day
• 450+ questions in history, geography, nature, society, religion and more — in Arabic and English

No ads, and an account is optional. Type your name and play!

### Graphics (Play Console → Main store listing)

| Item | Size | Notes |
|---|---|---|
| App icon | 512 × 512 PNG | from `apps/mobile/assets/icon.png` (scale down) |
| Feature graphic | 1024 × 500 PNG/JPG | logo + "خمّن أعلى 12 إجابة" on the mint green |
| Phone screenshots | 2–8, 1080 × 1920 or similar | home, lobby with players, a question with the circle and cards, the reveal, final scores, chat |

**Category:** Games → Trivia. **Tags:** Party, Trivia, Word.

## 3. Play Console forms

### App content → Privacy policy
`https://outrank-g6mn.onrender.com/privacy`

### App content → Ads
**No**, the app has no ads.

### App content → App access
"All functionality is available without special access" (an account is optional; guests can play everything).

### App content → Target audience and content
- Age groups: **13–15, 16–17, 18+** (do NOT tick under-13 — that brings the Families policy).
- Appeals to children: **No**.

### App content → Content rating (IARC questionnaire)
- Category: Game (trivia).
- Violence, fear, sexuality, gambling, drugs, bad language from the developer: **No**.
- **Users can interact / exchange content: Yes** (text chat and voice chat between players).
- Shares location: No. Digital purchases: No.
- Expected result: Everyone / PEGI 3–7 with "Users Interact".

### App content → Data safety
- Does the app collect or share user data? **Yes, collects** (not shared).
- Is all data encrypted in transit? **Yes**.
- Can users ask for data to be deleted? **Yes** (in the app: Profile → Delete my data).

| Data type | Collected | Shared | Required? | Purpose |
|---|---|---|---|---|
| Personal info → Name (nickname) | Yes | No | Optional (needed to join games) | App functionality, Account management |
| Personal info → Email address | Yes | No | Optional (only with an account) | Account management |
| Personal info → Phone number | Yes | No | Optional | Account management |
| Personal info → Other info (gender) | Yes | No | Optional (only with an account) | Account management |
| Photos and videos → Photos (profile picture) | Yes | No | Optional | App functionality |
| Messages → Other in-app messages (game chat) | Yes | No | Optional | App functionality |
| Audio → Voice or sound recordings | **No** — voice is streamed live, never stored | — | — | — |
| App activity → Other actions (games played, answers, scores) | Yes | No | Required | App functionality, analytics of own stats |
| Device or other IDs (random app ID) | Yes | No | Required | App functionality |
| Camera for QR | **No** — the QR scan stays on the phone | — | — | — |
| Location, contacts, financial, health | No | — | — | — |

Processed ephemerally? Voice: yes (not stored). Everything else: stored.

### App content → Government apps / Financial features / Health
Not applicable → **No**.

## 4. Release steps

1. Create the Play Console developer account ($25) and finish identity checks.
2. Create the app: name "Outrank", default language **Arabic**, Game, Free.
3. Fill sections 2 and 3 above.
4. Build the store file: `npx eas-cli@latest build -p android --profile production` (makes an .aab).
5. **Testing → Closed testing:** upload the .aab, add at least 12 testers' Gmail addresses, and keep the test running for 14 days. They must install from the Play link (not the APK).
6. After 14 days: **Apply for production access**, then upload to Production and send for review (1–7 days).
7. Before step 5: upgrade the Render service to **Starter** so it never sleeps.

## 5. What the app already does for the store rules

- Privacy policy and terms pages (Arabic and English), linked in Profile → Privacy and data.
- **Delete my data** in Profile: deletes name, picture, stats, chat messages and the account (email, gender, phone); the app starts fresh.
- **Optional account:** sign in with a 6-digit email code (no password). Needs `RESEND_API_KEY` and `MAIL_FROM` on Render.
- Chat moderation: anyone can **report** a message or **hide** a player's messages; two reports hide a
  message for everyone; the host can delete messages and mute players; common bad words show as ***.
- Only the permissions it needs: internet, camera (QR), microphone (voice chat), audio settings.
  Storage, draw-over-apps, background audio and Face ID are removed.
- iOS: camera and microphone explanations, and "no special encryption" set for App Store export rules.
- Test tools (test players, practice) never show in the store build (`EXPO_PUBLIC_STORE_BUILD`).
  Before launch, also remove `DEV_TOOLS` from the Render service so the server refuses them too.

## 6. App Store (later)

Apple Developer Program: $99 a year. No Mac is needed: EAS builds and uploads it (`eas build -p ios`, `eas submit`).
The same privacy page, report/hide and delete-my-data already meet Apple's rules for chat apps (1.2)
and account-free apps. Apple will also ask for a support URL — the privacy page or a simple contact page works.
