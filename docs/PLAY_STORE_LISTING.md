# Play Console answers for Cric Scores (`com.cricscores.live`)

Drafted from the app's code. Read every line before you submit: you are the one declaring it to Google.
Items marked **DECIDE** or **FILL** need you.

## 1. Store listing

**App name** (30 characters max): `Cric Scores`

**Short description** (80 characters max):

> Score cricket ball by ball, track stats and show live graphics on your stream.

**Full description:**

> Cric Scores is a simple way to score your cricket matches on your phone.
>
> SCORE EVERY BALL
> • Runs, wides, no balls, byes, wickets and run outs
> • Undo a wrong entry
> • Live scorecard with batting and bowling figures
>
> TEAMS AND TOURNAMENTS
> • Create teams and add players
> • Run tournaments and invite captains
>
> STATS AND HISTORY
> • Match history and player statistics
> • Share a scorecard as a PDF
>
> SHARE IT LIVE
> • Others can follow your match with the Match ID
> • Add score graphics to your live stream with a paid plan
>
> Sign in with your mobile number. The app shows ads. Stream graphics plans are one-time purchases with no auto-renewal.

**Graphics**

| Item | File |
|---|---|
| App icon (512×512) | `store-assets/Logo.png` |
| Feature graphic (1024×500) | `store-assets/Banner.png` |
| Phone screenshots | `store-assets/screenshots/1-scoring.jpg` to `6-tournament.jpg` |

**Category:** Sports. **Contact email:** FILL (must be a working address).

## 2. App content

| Form | Answer |
|---|---|
| Privacy policy | FILL the page address once published |
| Ads | Yes, the app contains ads |
| Advertising ID | Yes. Purposes: advertising or marketing, analytics |
| App access | Some features need sign-in. Give reviewers a phone number and code (see below) |
| Target audience | DECIDE. Suggested: 18 and over. Including children under 13 adds strict rules |
| News app | No |
| Government app | No |
| Financial features | None |
| Health features | None |

### App access (Google cannot review the app without this)

In Firebase → Authentication → Sign-in method → Phone → test numbers, keep **one** test number only for Google's reviewers.
Enter that number and its code in Play Console. Do not write them in this repository.
Use an account with sample teams and one live match, and no personal data.

### Content rating questionnaire

- Category: the utility / other app type, not a game.
- Violence, sexual content, bad language, drugs, gambling: No.
- Users can share content with others: **Yes** (team names, player names, photos, news posters).
- In-app purchases: Yes.

## 3. Data safety

**Is data encrypted in transit?** Yes.
**Can users ask for deletion?** Yes, in the app (Settings → Delete Account) and at FILL (web page address).

| Data type | Collected | Shared | Required or optional | Purpose |
|---|---|---|---|---|
| Name | Yes | No | Required | Account, app functions |
| Phone number | Yes | No | Required | Sign-in |
| Email address | Yes | No | Optional | Account |
| User IDs | Yes | No | Required | Account |
| Other info (district, playing role, batting and bowling style) | Yes | No | Optional | App functions |
| Photos | Yes | No | Optional | Profile, team logos, posters |
| Other user-generated content (matches, teams, tournaments) | Yes | No | Required | App functions |
| Purchase history | Yes | No | Optional | Plans, support |
| App interactions | Yes | Yes (ads) | Required | Analytics, advertising |
| Diagnostics | Yes | Yes (ads) | Required | Analytics, advertising |
| Approximate location (worked out from IP address by the ad library) | Yes | Yes (ads) | Required | Advertising |
| Device or other IDs | Yes | Yes (ads) | Required | Advertising, analytics |

Not collected: precise location, contacts, messages, audio, files, calendar, health, web history.

Notes:

- The ad rows follow what Google's Mobile Ads library collects. Check Google's current "data disclosure" page for that library before submitting.
- Payments in the Play build are handled by Google, so no card or bank data reaches the app. If you later ship `choice` mode, add that Razorpay processes payments.
- The match summary feature sends match details, including player names, to Google's Gemini service from our server.
- Account deletion keeps payment records. The privacy policy must say so.

## 4. Known risks before review

1. **News posters have no "report" or "block" button.** Google expects both where users see each other's content. Either add them or turn posters off.
2. **The database rules leave `pinAuth`, `otpLimits` and `otpAttempts` open.** Fix before more people use the app.
3. **The AI match summary stopped working** when Gemini credits ran out (seen 26 December 2026). Add credits or hide the button.
4. Some screens still say "CricketScorer" while the store says "Cric Scores".
