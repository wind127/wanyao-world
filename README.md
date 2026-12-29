# Wanyao Mountain · The Lujiang Scroll 3.0

**English** · [简体中文](README.zh-CN.md) · **[Play online (Chinese)](https://wind127.github.io/wanyao-world/)** · [Day 1 in English](docs/day-one.en.md) · [Try the day 5 save](#five-days-at-the-ferry-shop) · [Quick start](#quick-start) · [Play guide (Chinese)](开始游玩.txt)

**What if the shopkeeper repaid his debt today?** In this offline world simulator for fans of branching stories, play both choices from the same day. Watch 60 humans and 40 spirits live out a year in seven settlements. In the [ferry shop example](#five-days-at-the-ferry-shop), paying early leaves Pei Ye 80 coins richer but one property short.

[![Lujiang settlements and news from White Dragon Ferry. Click to enter the world.](docs/atlas.webp)](https://wind127.github.io/wanyao-world/)

## Quick start

**One-line setup prompt** for a local AI assistant

```text
Install https://github.com/wind127/wanyao-world offline, leave existing saves untouched, verify the opening in a separate browser profile and return the game path.
```

[Enter the world (Chinese)](https://wind127.github.io/wanyao-world/) and click **听见铜铃** (Hear the bronze bell) at White Dragon Ferry. The [English walkthrough](docs/day-one.en.md) pairs each Chinese choice with its meaning. Try buying a bowl or using a wet sleeve, then follow two different paths back to the river.

**Offline** · [Download the full ZIP](https://github.com/wind127/wanyao-world/archive/refs/heads/main.zip), extract it and open the top-level `index.html` in Edge or Chrome. Keep the guide, both sample saves and the evaluation book. No account or API key required.

**Keep your world.** Reopen the same file in the same browser profile. Before moving, updating or importing an example, choose **存档与新世界 → 导出存档** (Export save). Keep the JSON with the original HTML and use **导入存档** (Import) to restore it. Test in a separate profile.

## Your first day ashore

- **Follow a story.** The first boat is leaving White Dragon Ferry. A little green river snail with a cracked shell calls out for Pei Ye to wait. Click **听见铜铃** (Hear the bronze bell) at the bottom right. Try tearing off a strip of sleeve and taking Xiaochi into the reeds. The default opening has 16 routes to 4 endings.
- **Step into someone's life.** Select **白龙渡** (White Dragon Ferry), find Shi Dayou (石大有) and take a job as him. Click his portrait to see how much closer he is to owning that food shop. You can step away anytime and let him choose for himself.
- **Watch a year go by.** Click **第 1 日** (Day 1) to open the Lujiang Almanac, then choose **推演 360 日** (Simulate 360 days). Each month has a major event. Click it to read that day's paper. Visit **话本阁** (Story Pavilion) to follow a different protagonist.
- **Take another path.** Open **存档与新世界** in the upper right to export progress, revisit a day or start a new world. Starting over, importing and rewinding keep just one previous scroll. You can switch between the latest two. Export anything you want to keep before trying a sample.

## Five days at the ferry shop

On day 1, play as Pei Ye (裴野). Scroll to **经营与借贷** (Business and loans) and choose **买下渡头粉铺** (Buy the Ferry Shop). On day 2, the sale goes through. Pei Ye pays Qin Zhaoshui 73 coins and becomes the owner. Choose **雇路观潮帮渡头粉铺做工** to hire Lu Guanchao. Rice costs 15 coins and wages cost 5. The shop turns out five rice cakes. Select **出售渡头粉铺存货** (Sell the shop’s stock) to sell them to the public granary of the Bureau of Astronomy for 35 coins. That's 15 coins in profit on one batch. The shop has yet to pay for itself.

**Jump straight to day 5.** Before importing, use a separate browser profile or choose **存档与新世界 → 导出存档** to export any scroll you want to keep. Importing keeps your current world as the previous scroll and replaces the older backup.

Choose **Download raw file** on the [day 5 save](docs/ferry-shop.json), then **存档与新世界 → 导入存档**. Pei Ye has just borrowed 36 coins from Shi Dayou. In **实验室 → 家业** (Lab → Holdings), check his two deeds and the loan due on day 17. The total, including interest, is 39 coins. [View his holdings and loan](docs/shop.webp).

Open **平行推演** (Parallel simulation). In scroll A, choose **归还石大有借款** (Repay Shi Dayou). In scroll B, choose **旁观一日** (Watch for a day). Simulate 360 days. In this save, scroll A ends with **80 more coins in net worth** and one fewer property than scroll B. Weather and chance encounters can change too. A different opening may lead elsewhere. To continue from day 365, select **接续甲卷** or **接续乙卷**. Closing the results instead returns you to day 5 in the original scroll. Click **今日行动** (Today's action) to play from there.

![On day 365, paying early leaves Pei Ye with 1,951 coins in net worth and 6 properties. Waiting leaves him with 1,871 coins and 7 properties.](docs/ferry-outcome.png)

**World Lab.** The wealth page ranks all 100 residents by net worth. On the relationship map, click portraits to follow connections. Find out who brought someone news or how a failure changed their concerns. The factions page has month-end records for the past year. Open the newspaper or a life story to revisit the day something changed.

![A resident's relationships and approach to making decisions](docs/network.webp)

**How a business changes a person.** Boats bring grain from neighboring settlements. Shops process stored grain. Farms buy seed and wait for the next crop after harvest. Hired hands get paid that day. Residents care about favors, fear losses, hope for a profit and remember unfinished business. Experience shapes what they plan next, what they put into it and whom they take along.

**When money runs short.** Before borrowing on their own, residents check whether they can keep enough for six meals or have property to sell. You can make a riskier choice for them. If cash falls short at repayment, the borrower first tries to auction property. The lender bears any remaining loss. A bankrupt resident can't borrow for 30 days. Holdings shows relevant entries from the twelve latest settlements. After missing a meal, a resident who still can't afford the next one can combine pocket money with faction funds. Their biography records where this last happened and how much it cost.

## Eight coins, ten years later

To see how a small favor can linger for a decade, [download the ten-year sample from 2.0](docs/ten-years.json) and import it through **存档与新世界**. The eight coins Pei Ye gave Lu Guanchao come up again on days 369 and 3,602. Open **命书** (Book of Lives), switch to Lu Guanchao (路观潮), choose **恩怨** (Favors and grudges) and read the paper from that day. Importing keeps your current progress as the previous scroll and replaces the older backup. New worlds use 3.0 rules, so the same seed can lead to a different story.

**Book of Lives.** In a new world, choose **命书 → 推演 360 日再看** to read Pei Ye's plans through his first year. This advances the current world. Some people put money down before market day, some prefer to try a few more times and others turn to an old acquaintance for help. Click **缘起** (How it began) beside a decision to visit the day that changed someone's mind.

![Bai Zhi's plans, an old favor and a link to that day's paper](docs/fate.webp)

**Parallel simulation.** Start today or on any of the last 90 days. Give the same person two different choices on the first day only, then watch each path unfold for 30, 90 or 360 days. Compare cash on the first and last days. For local grain stocks, whereabouts and relationships, compare the starting point with each outcome. Expand each scroll's news. Weather and encounters may vary with your choices. A preview leaves your progress intact. Continuing a timeline keeps the original as your previous scroll.

![Compare two choices for Bai Zhi from the same starting day](docs/fork.webp)

## Life along the Lujiang

| In the game | What you can do |
| --- | --- |
| 山河图 · Map | Visit seven settlements. Check grain prices, stores, levees, prosperity and residents. Red marks the location of your current character or Pei Ye when you're observing. Zoom, pan or reset the view. |
| 众生录 · Residents | Search 60 humans and 40 spirits. Explore wishes, secrets, friendships and each person's twelve latest memories. Filter by faction or the people you follow. |
| 实验室 · Lab | Study wealth, social position, property and loan records for all 100 residents. Follow sworn kin, teachers, apprentices and partners. Trace changes in temperament, reputation and the fortunes of six factions. |
| 命书 · Book of Lives | Browse someone's history by year, plans, favors, grudges or experiences. Click a name to open another person's record. |
| 平行推演 · Parallel simulation | Compare two paths for one person and continue either. Older scrolls work too. |
| 势力志 · Factions | Compare influence and public accounts across the six factions. Residents can draw on their faction's resources to use their skills. Famine relief draws on those funds too. |
| 江湖见闻 · News | Read today's news, recent experiences and 45 days of updates on people you follow. Click a portrait for a person or a headline for an event. |
| 万妖山日报 · Daily paper | Enter any past day to read that issue and download the text. |
| 话本阁 · Story Pavilion | Read short chapters drawn from events that happened in this world. Check the sources at the end. A character search also looks back through the last seven days of news. |

Time advances one day at a time, automatically or in fast-forward. Making a choice for a character also takes a day. If you just click **下一日** (Next day), everyone acts independently. Opening details or moving the tab to the background pauses the simulation. When you close the browser, the world waits on the same day.

## Things to try

- **Read the ledger.** At month's end, residents set aside money for ten meals and save a fifth of the rest toward their wishes. They can draw on savings when hungry. Factions can also give relief to others. Check biographies and faction accounts.
- **Wait for a letter.** If business partners or a couple fall out and haven't reconciled after ten days, someone may send an apology or return a red cord. News can reach people on the opposite bank.
- **Work a few jobs in a row.** The results show the day's net income and let you repeat the action with a click. Open the story collection to see how one protagonist handles different jobs.
- **Use the keyboard.** Press Enter when a resident search returns just one person. Use the left and right arrows to turn pages in the newspaper, stories and almanac.

**Continue an older save.** Saves from 1.0, 1.1 and 2.0 replay and continue under their own rules. To try business management and the Lab, start a new scroll through **存档与新世界**. A new 3.0 scroll cannot be imported into earlier versions.

**Keep your saves.** Progress stays in the current browser. Export JSON before switching devices, moving the file or clearing browser data. The **存档与新世界** button turns red when storage is restricted, an older save has a problem or another window has already changed your save. Export your current progress. Saves contain compact records such as the seed, date, actions and followed residents. Loading replays those records under the corresponding rules. Keep each save with its matching HTML version.

## Simulation limits

- This is a standalone story in a fictional world. Local rules drive the simulation. The stories combine written scenes and events, so familiar dialogue can return over a long game. Some supporting characters share stylized portraits.
- A month has 30 days, a year has 360 and a scroll lasts up to 100 years. Character ages stay fixed and there is no generational succession. Progress toward wishes can bring financial support. Later stories will decide the characters' ultimate fates.
- The Book of Lives archives major experiences. Up to six past favors or grudges per person can influence future choices, alongside twelve short-term memories. People who've received help still weigh money, relationships and timing. They may never repay a favor.
- The economy has 21 fixed properties across seven settlements. Residents can buy, sell, hire, take jobs and lend or borrow. Work and harvests still provide baseline income and grain. Net worth includes savings toward wishes, property and receivables, less debt. Cash, debt, bankruptcy and holdings determine who counts as a hired worker, small household, proprietor or large household.
- Sworn kin and teacher–apprentice ties are set at the start. Partnerships change as people team up or split. Reputation spreads one step. Each person retains three recent secondhand accounts and three changes of temperament. The relationship view focuses on six people around the selected resident. Families don't grow or pass on inheritances during the century.
- With focus on an empty area of the map, press Space to advance a day. Esc closes a panel. On desktop, use a recent Edge or Chrome. On mobile, choose a browser that runs local HTML and JavaScript. Some file previewers can't run the game.

## Development and verification

Open the [offline evaluation book](eval/reports/index.html) in the download to compare 2.0 and 3.0, inspect year-long runs of a thousand worlds, follow a century of markets and see how one business deal diverges over ten years. Read the [evaluation and reproduction guide](eval/README.md) on GitHub or download the [blind reading page](eval/reports/blind.html) to try the stories.

Use Node.js 22 and npm for development. Playing requires no developer tools.

```sh
npm ci
npm run eval:verify
npm run check
npm run eval:quick
npm run eval:compare
npm run test:century
```

`npm run check` builds the page, runs rule tests and checks offline play at 12 viewport sizes. On Windows it uses the installed Edge by default. Elsewhere, run `npx playwright install chromium` first. A full comparison requires Git history including the 2.0 commit. Routine evaluations go to local `.test-output/`. The separate `eval:verify` command checks the reports shipped in the repository.

**Build the offline package.** Run `npm run pack:offline` on a committed version. It verifies the evaluation reports, then takes the game, instructions, two saves, evaluation book and blind reading page from the current Git commit. It writes a ZIP and matching `.sha256` file under `dist/`. Check the file with `Get-FileHash -Algorithm SHA256 .\dist\wanyao-world-3.0.0.zip` in PowerShell. On Linux, enter `dist/` and run `sha256sum -c wanyao-world-3.0.0.zip.sha256`.

| Files | What they handle |
| --- | --- |
| `src/cast.js`, `src/engine.js` | Cast, random sequence, weather, income and expenses, memory, relationships and actions |
| `src/commerce.js`, `src/social.js` | Business, settlement of debts, social position, mood, networks and retold news |
| `src/lab.js`, `src/trend.js` | Lab charts, personal ledgers and monthly snapshots |
| `src/intent.js`, `src/keeps.js` | Goals, decisions, later stages of plans, favors and grudges across years |
| `src/fate.js`, `src/fork.js` | Life records and parallel simulations |
| `src/bell.js`, `src/story.js` | Bronze bell story, newspaper and short fiction |
| `src/session.js`, `src/storage.js` | Almanac, save replay, import validation and two-scroll storage |
| `src/main.js`, `src/views.js`, `src/icons.js`, `src/style.css` | Interaction, views, icons and styles |
| `scripts/build.js` | Bundles the logic with esbuild, compresses and embeds art, and creates the single-file game |
| `eval/` | Evaluation tools, three generations of sample saves, fixed seeds, offline comparisons, blind reading page and raw data |

[3.0 results](eval/README.md) · [Evaluation plan](eval/PLAN-3.md) · [Original plan](docs/PLAN.md) · [Original QA](docs/QA.md) · [Map art and prompt](docs/map-prompt.md) · [Portraits and prompt](docs/faces-prompt.md)
