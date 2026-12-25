-- 為題敘補上逐筆範例說明，取代「見下方範例輸入與輸出。」。
-- 題號、題敘特徵、第一組範例都相符，且佔位句恰好出現一次才更新；
-- 管理員改過的題目、測資、評測紀錄都不受影響，重複執行也不會再變動。

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 5 筆轉換：

- `A 00:05`：小時是 0，要寫成 `12`，並標 `AM`，得到 `12:05 AM`。
- `A 12:30`：正午這一小時仍寫 `12`，但標 `PM`，得到 `12:30 PM`。
- `A 17:07`：$17-12=5$，小時不補零、分鐘保留兩位，得到 `5:07 PM`。
- `B 12:00 AM`：這是午夜，不是正午，得到 `00:00`。
- `B 9:45 PM`：$9+12=21$，得到 `21:45`。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e007'
  AND instr("statement", '小潔在整理各國的時間格式') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '5
A 00:05
A 12:30
A 17:07
B 12:00 AM
B 9:45 PM'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 3 個時刻：

- `12:21` 本身就是迴文時刻，但題目要**嚴格晚於**它，所以不能回答自己。下一個是 `13:31`，相差 70 分鐘。
- `23:59` 之後今天已經沒有迴文時刻，取隔天的 `00:00`，只要等 1 分鐘。
- `05:51` 剛好錯過 `05:50`。6 到 9 點倒過來是 60、70、80、90 分，都不是合法的分鐘，所以要等到 `10:01`，共 250 分鐘。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e008'
  AND instr("statement", '就稱為「迴文時刻」') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
12:21
23:59
05:51'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 3 個秒數：

- $0$ 秒：天數與時、分、秒都是 0，欄位仍要補成兩位，所以是 `0 天 00:00:00`。
- $3661 = 3600 + 60 + 1$：剛好 1 小時 1 分 1 秒，不滿一天，天數為 0。
- $200000 = 2 \times 86400 + 27200$，而 $27200 = 7 \times 3600 + 33 \times 60 + 20$，所以是 `2 天 07:33:20`。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e009'
  AND instr("statement", '計時板只會顯示「天數」') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
0
3661
200000'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 3 個日期：

- 2024 年 3 月 1 日：2024 是閏年，前兩個月共 $31+29=60$ 天，所以這天是第 61 天，還剩 $366-61=305$ 天。
- 2023 年 12 月 31 日：平年的最後一天，是第 365 天，剩 0 天。
- 1900 年 3 月 1 日：1900 能被 100 整除、但不能被 400 整除，是平年。前兩個月共 $31+28=59$ 天，所以是第 60 天，還剩 $365-60=305$ 天。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e010'
  AND instr("statement", '月曆公司要為每一天印上') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
2024 3 1
2023 12 31
1900 3 1'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '角度都從 12 點方向順時針量起：

- `03:00`：時針在 90 度，分針在 0 度，夾角 90 度。
- `12:30`：時針已經離開 12，走到 $30 \times 0.5 = 15$ 度；分針在 180 度，夾角 165 度，不是 180 度。
- `18:00`：看起來和 6 點相同，時針在 180 度，分針在 0 度，夾角 180 度。
- `07:23`：時針在 $7 \times 30 + 23 \times 0.5 = 221.5$ 度，分針在 $23 \times 6 = 138$ 度，夾角 83.5 度。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e011'
  AND instr("statement", '一個標準的 12 小時類比時鐘，時針每分鐘轉') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
03:00
12:30
18:00
07:23'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 4 座時鐘，都在找最小的 $k$，讓 $k \cdot a$ 是 43200 的倍數：

- $a=60$：每天快 60 秒，要 $43200 \div 60 = 720$ 天才快滿一圈。
- $a=-7$：走慢也一樣，累積慢了整圈就會對上。7 和 43200 沒有大於 1 的公因數，所以要整整 43200 天。
- $a=43200$：一天就快了整整一圈，所以 $k=1$。
- $a=3600$：每天快 1 小時，12 天後剛好快一圈。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e012'
  AND instr("statement", '一座老時鐘有 12 小時刻度的表盤') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
60
-7
43200
3600'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 4 項工作：

- 星期三 14:30 開始、需要 200 分鐘：當天做得完，在 17:50 完成。
- 星期五 17:00 開始、需要 120 分鐘：到 18:00 只做了 60 分鐘，週末停工，剩下 60 分鐘從星期一 09:00 做到 10:00。
- 星期六 10:00 開始、需要 60 分鐘：週末不加工，等到星期一 09:00 才開始累計，10:00 完成。
- 星期一 09:00 開始、需要 540 分鐘：剛好用完一整天，完成時刻寫當天的 18:00，不是隔天 09:00。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e013'
  AND instr("statement", '某工廠的設備只在「工作時段」進行加工') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
3 14:30 200
5 17:00 120
6 10:00 60
1 09:00 540'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 4 筆查詢：

- 2024 年 11 月的星期四依序是 7、14、21、28 日，第 4 個是 28 日。
- 2024 是閏年，2 月的星期四有 1、8、15、22、29 日，第 5 個存在，是 29 日。
- 2023 年 2 月的星期三只有 1、8、15、22 日，沒有第 5 個，所以輸出 `無`。
- $n=-1$ 要找最後一個。2025 年 5 月的星期一是 5、12、19、26 日，答案是 26 日。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e014'
  AND instr("statement", '許多節日定義在') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
2024 11 4 4
2024 2 4 5
2023 2 3 5
2025 5 1 -1'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '可以先減去來源時區的位移換成 UTC，再加上目標時區的位移：

- 第 1 筆的 UTC 就是 2024-02-28 23:30，加 5 小時 45 分後跨到隔天。2024 是閏年，所以是 `2024-02-29 05:15`，不是 3 月 1 日。
- 第 2 筆換成 UTC 是 2023-12-31 15:10，再減 5 小時，得到 `2023-12-31 10:10`。日期退回前一年。
- 第 3 筆的來源時區是 `-08:00`，換成 UTC 要**加** 8 小時，為 2024-01-01 06:00；再加 14 小時，得到 `2024-01-01 20:00`。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e015'
  AND instr("statement", '某跨國團隊要排會議') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
2024-02-28 23:30 +00:00 +05:45
2024-01-01 00:10 +09:00 -05:00
2023-12-31 22:00 -08:00 +14:00'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '**範例 1**：把三個人的空閒時段都換成 UTC：

- 第 1 位快 480 分鐘，當地 09:00～18:00 是 UTC 01:00～10:00。
- 第 2 位的當地時間就是 UTC，為 08:00～17:00。
- 第 3 位慢 300 分鐘，當地 00:00～13:00 是 UTC 05:00～18:00。

三段的共同部分是 08:00～10:00，長度 120 分鐘，所以輸出 `120 08:00`。

**範例 2**：兩人的當地空閒時間都是 10:00～11:40，但換成 UTC 後，一位是 10:00～11:40，另一位是 05:00～06:40，完全沒有重疊，只輸出 `0`。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e016'
  AND instr("statement", '一場線上會議有') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
480 540 1080
0 480 1020
-300 0 780'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '**範例 1**：值勤從 20:00 到隔天 07:00，共有兩次。

- 第 0 天 20:00 開始時已經日落。第 1 天 06:30 日出，之後到 07:00 算白天，所以黑夜是 20:00～06:30，共 630 分鐘。
- 第 1 天 20:00 開始。第 2 天 07:00 才日出，剛好是下班時刻，整段 660 分鐘都是黑夜。

合計 $630+660=1290$ 分鐘。

**範例 2**：$s=e$，表示從第 0 天 12:00 值勤到第 1 天 12:00，整整 24 小時。其中黑夜是 19:00 到隔天 05:00，共 600 分鐘。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e017'
  AND instr("statement", '保全公司記錄了連續') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '2
06:00 18:00
06:30 17:30
07:00 17:00
20:00 07:00'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 3 筆：

- 2024 是閏年，2 月 28 日 12:00:00 到 3 月 1 日 12:00:00 剛好 2 天。活動早了 1 秒，所以是 1 天 23 小時 59 分 59 秒。
- 從 23:59:00 到隔天 00:00:30 只有 90 秒。雖然跨了年，天數仍是 0，結果是 1 分 30 秒。
- 2000 年能被 400 整除，是閏年，全年 366 天。到年底最後一秒還差 1 秒才滿 366 天，所以是 365 天 23 小時 59 分 59 秒。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e018'
  AND instr("statement", '活動倒數計時板需要顯示') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
2024-02-28 12:00:00 2024-03-01 11:59:59
2023-12-31 23:59:00 2024-01-01 00:00:30
2000-01-01 00:00:00 2000-12-31 23:59:59'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '第 0 次扣款是 2024 年 1 月 31 日，之後每次都從原本的「31 日」重新計算：

- $k=0$：1 月 31 日是星期三，不順延。
- $k=1$：2 月沒有 31 日，改為最後一天 2 月 29 日，是星期四，不順延。
- $k=2$：名義日期回到 3 月 31 日，不會因為上次改成 29 日而變成 3 月 29 日。這天是星期日，順延到星期一，也就是 4 月 1 日。
- $k=3$：4 月只有 30 天，名義日期是 4 月 30 日，星期二，不順延。
- $k=11$：12 月 31 日是星期二，不順延。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e019'
  AND instr("statement", '某信用卡每個月固定在同一個') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '2024 1 31
5
0
1
2
3
11'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '要判斷一天屬於哪個 ISO 週年，看它那一週的星期四在哪一年：

- 2021 年 1 月 1 日是星期五，同一週的星期四是 2020 年 12 月 31 日，所以屬於 2020 年，是第 53 週。
- 2024 年 12 月 30 日是星期一，同一週的星期四是 2025 年 1 月 2 日，所以已經算 2025 年第 1 週。
- 2026 年 1 月 1 日本身就是星期四，屬於 2026 年第 1 週。
- 2024 年第 1 週從 1 月 1 日開始。5 月 15 日在 135 天之後，$\lfloor 135 / 7 \rfloor = 19$，所以是第 20 週；這天是星期三，最後一欄為 3。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e020'
  AND instr("statement", '把一年切成以星期一為首的週') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
2021 1 1
2024 12 30
2026 1 1
2024 5 15'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '這間店在星期一、三、四、五的 09:00～18:00 營業，其餘公休：

- 星期一 12:00 正在營業，答案是 0。
- 星期一 18:00 剛好打烊，不算營業。星期二公休，要等到星期三 09:00，共 39 小時，即 2340 分鐘。
- 星期五 20:00 已經打烊，要跨過週末等到星期一 09:00，共 61 小時，即 3660 分鐘。
- 星期六 00:00 等到星期一 09:00，共 57 小時，即 3420 分鐘。
- 星期二 09:00 是公休日，要等到星期三 09:00，剛好一天，即 1440 分鐘。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e021'
  AND instr("statement", '一間店每週有固定的營業時間表') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '09:00 18:00
CLOSED
09:00 18:00
09:00 18:00
09:00 18:00
CLOSED
CLOSED
5
1 12:00
1 18:00
5 20:00
6 00:00
2 09:00'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 4 個儒略曆日期：

- 1582 年 10 月 5 日：當時兩種曆法差 10 天，得到 10 月 15 日。
- 1918 年 1 月 31 日：當時差 13 天，得到 2 月 13 日。
- 1900 年 2 月 29 日：這天只存在於儒略曆，因為 1900 在格里曆是平年。儒略曆的前一天（2 月 28 日）是格里曆 3 月 12 日，所以這天是 3 月 13 日。
- 9999 年 12 月 31 日：兩種曆法已經差了 73 天，日期進入西元 10000 年，年份直接輸出五位，得到 `10000-03-13`。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e022'
  AND instr("statement", '古文獻上的日期常需換算') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
1582 10 5
1918 1 31
1900 2 29
9999 12 31'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '前三筆都是 2000 年 2 月 29 日出生：

- 查詢 2023 年 2 月 28 日：2023 不是閏年，當年生日改為 3 月 1 日，還沒到，所以是 22 歲，下一次生日是 `2023-03-01`。
- 查詢 2023 年 3 月 1 日：當天就是生日，已滿 23 歲。下一次生日在閏年 2024，為 `2024-02-29`。
- 查詢 2024 年 2 月 29 日：當天滿 24 歲。2025 不是閏年，下一次生日是 `2025-03-01`。

第 4 筆是 2010 年 6 月 15 日出生，查詢日 2024 年 6 月 14 日正好是生日前一天，所以仍是 13 歲，下一次生日就是隔天。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e023'
  AND instr("statement", '出生的人，在非閏年沒有生日') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
2000 2 29 2023 2 28
2000 2 29 2023 3 1
2000 2 29 2024 2 29
2010 6 15 2024 6 14'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 5 個字串，依「年/月/日、月/日/年、日/月/年」的順序檢查：

- `03/04/05`：三種解讀分別是 2003-04-05、2005-03-04、2005-04-03，都合法而且不同，最早的是 2003-04-05。
- `5/5/5`：三種解讀都是 2005-05-05，相同日期只算一次，所以個數是 1。
- `13/12/24`：可以是 2013-12-24 或 2024-12-13。月/日/年會得到 13 月，不合法，所以個數是 2。
- `31/4/1`：只有 2031-04-01 合法。月/日/年會得到 31 月；日/月/年會得到 4 月 31 日，都不存在。
- `00/2/29`：2000 年是閏年，2000-02-29 合法。另外兩種解讀的月或日是 0，不合法。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e024'
  AND instr("statement", '某資料庫匯入了許多寫成') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '5
03/04/05
5/5/5
13/12/24
31/4/1
00/2/29'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '分針每分鐘比時針多轉 $6-0.5=5.5$ 度，720 分鐘共多轉 3960 度，也就是 11 圈：

- `0 720 0`：多轉的角度是 360 的倍數時重合。從 0 圈到 11 圈，頭尾兩個端點都算，共 12 次。
- `0 720 90`：每多轉一圈，會在 90 度與 270 度各出現一次夾角 90 度，共 $11 \times 2 = 22$ 次。
- `0 1440 180`：180 度每圈只出現一次，1440 分鐘多轉 22 圈，共 22 次。
- `100 100 5`：區間只有一個時刻。此時多轉 550 度，等於一圈又 190 度，較小夾角是 170 度，不是 5 度，所以是 0 次。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e025'
  AND instr("statement", '一個標準 12 小時類比時鐘，在第') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
0 720 0
0 720 90
0 1440 180
100 100 5'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 4 組任務：

- A 在 0、2、4、… 分鐘啟動，B 在 1、3、5、… 分鐘啟動，一奇一偶，永遠不會同時，輸出 `-1`。
- A 在 3、7、11、…，B 在 1、7、13、…，最早在第 7 分鐘同時啟動，即第 0 天 `00:07`。
- A 永遠在每小時的第 5 分鐘啟動，B 永遠在 `00:00` 啟動，不會同時，輸出 `-1`。
- 兩個任務第一次都在第 0 分鐘啟動，$x=0$ 也算，所以輸出 `0 0 00:00`。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e026'
  AND instr("statement", '系統裡有兩個定時任務') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
0 2 1 2
3 4 1 6
5 60 0 1440
0 90 0 1440'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '三個班次的牆上時間都相差 8 小時，但真實長度不同：

- 第 1 班跨過 2024 年 3 月 10 日（3 月第二個星期日）的 02:00，時鐘往前撥，少了一小時，真實為 420 分鐘。
- 第 2 班跨過 2024 年 11 月 3 日（11 月第一個星期日）的 02:00，時鐘往回撥，多了一小時，真實為 540 分鐘。
- 第 3 班整段都在夏令時間內，真實為 480 分鐘。

總和是 $420+540+480=1440$。超過 480 分鐘的只有第 2 班；第 3 班剛好等於 480，不算，所以個數是 1。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e027'
  AND instr("statement", '某地實施夏令時間') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
2024-03-09 22:00 2024-03-10 06:00
2024-11-02 22:00 2024-11-03 06:00
2024-06-15 08:00 2024-06-15 16:00'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '**範例 1**：$a=2$、$b=c=4$，依規則所有偶數年都是閏年。平年有 30 天，閏年的最後一個月多 5 天，共 35 天。

- 第 1 年是第 0～29 天，所以第 29 天是第 1 年的最後一天，即 `1 2 20`。
- 第 2 年從第 30 天開始，共 35 天，到第 64 天結束。
- 第 3 年從第 65 天開始，第 66 天就是 `3 1 2`。
- 第 4 年從第 95 天開始，所以第 100 天是該年第 6 天，即 `4 1 6`。

**範例 2**：和地球的格里曆月份天數相同，但這裡多出的一天加在**第 12 個月**，不是 2 月。前兩個月共 $31+28=59$ 天，所以第 59 天是 3 月 1 日；前兩年都是 365 天，第 365 天與第 730 天分別是第 2、3 年的第一天。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e028'
  AND instr("statement", '在某個外星球上') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '2
10 20
2 4 4 5
6
0
29
30
65
66
100'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '**範例 1**：三個任務的週期都是 10，只要看一個週期內的佔用區間：$[0,3)$、$[3,6)$、$[2,4)$。

- 任務 1 與任務 2 只在時刻 3 相接，左閉右開，不算撞期。
- 任務 1 與任務 3 在 $[2,3)$ 重疊，撞期。
- 任務 2 與任務 3 在 $[3,4)$ 重疊，撞期。

共有 2 對撞期。

**範例 2**（週期不同時）

輸入：

```text
2
4 0 1
6 3 1
```

輸出：

```text
0
```

任務 1 佔用 $[0,1)$、$[4,5)$、$[8,9)$、…，開始時刻都是偶數；任務 2 佔用 $[3,4)$、$[9,10)$、$[15,16)$、…，開始時刻都是奇數。兩者每次都只佔 1 單位時間，所以永遠不會重疊。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e029'
  AND instr("statement", '機房裡有') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '3
10 0 3
10 3 3
10 2 2'
  );

UPDATE "Problem"
SET "statement" = replace("statement", '見下方範例輸入與輸出。', '範例共有 4 筆查詢：

- 2024 年是閏年，1 月 1 日是星期一。下一個同樣條件的年份是 2052 年。
- 同樣從 2024 年開始，第 2 個是 2080 年。
- 2023 年是平年，1 月 1 日是星期日。2029 年的 1 月 1 日是星期一，不符合；第 1 個符合的是 2034 年。
- 2000 年是閏年，1 月 1 日是星期六。之後依序是 2028、2056、2084 年，第 3 個是 2084 年。')
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = 'e030'
  AND instr("statement", '兩個年份的「日曆完全相同」') > 0
  AND length("statement") - length(replace("statement", '見下方範例輸入與輸出。', '')) = 11
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = '4
2024 1
2024 2
2023 1
2000 3'
  );
