# Design Terms

How a person's plain words become the design terms the records are written in. A designer who says 「取消太搶眼了，跟結帳打架」 has seen a problem of visual hierarchy; the record names it so, in words the whole team follows, and keeps what they said beside it, so that the term never has to be taken on trust.

## When To Read

| Moment | Read |
| --- | --- |
| The Reason of a log entry is written from what someone said in plain words: a designer's answer, a PM's request, a review comment | Writing In Terms; The Terms |

## Writing In Terms

- **Name the idea behind the words.** The term says what kind of design problem or choice it is: 「兩個按鈕一樣大，不知道要按哪個」 becomes 「兩個實心按鈕互搶焦點；降低『繼續購物』的視覺權重（visual weight），讓『去結帳』成為唯一的主要操作（primary action）」. Take the term from The Terms below when one fits; otherwise the everyday word designers use for it.
- **Easy to follow.** The common word first (視覺層級, 留白, 對比), with the English in parentheses where the team uses it. A term a PM or an engineer may not know gets its meaning in a few plain words the first time it appears in an entry: 可發現性（discoverability，不用找就看得到）. At most two terms a sentence. A term from a textbook (Fitts's law, Gestalt) only when the point is exactly that, and with its meaning.
- **No more than the person said.** The term names what they meant; it adds no finding, measurement, rule, or certainty they did not give. 「我覺得有點擠」 is 「資訊密度偏高」, not 「違反 8 pt 間距系統」. A preference stays a preference (「設計師偏好較少的留白」), and a guess about users stays a guess.
- **The same decision, the same decider.** The wording changes; what was decided, its scope, and Confirmed by do not.
- **Their words beside it.** A Reason written from someone's words ends with them, in the language they spoke, at most 30 characters (cut at a natural break, with …): 「原話：取消太搶眼了」. A Reason that is the agent's own, from a principle or a check, needs none. When no term says it without changing what they meant, write their words as the Reason.
- **Where it is used.** The Reason of a `DECISION_LOG.md` entry ([project-memory.md](project-memory.md) › Keeping The Log Small), including the entry for each answer of a designer check. The designer check's Answer column and a convention written from someone's words keep their own words ([project-memory.md](project-memory.md) › When One Is Written); a story quotes the 原話 and shows the term version as uiux-director's record ([story.md](story.md) › Writing The Story).

| Plain words | In the record |
| --- | --- |
| 免運提示藏在下面，根本沒人看到 | 提高免運門檻的可見性（visibility）：使用者在看商品前就知道還差多少。原話：免運提示藏在下面，根本沒人看到 |
| 長輩看不懂紅色是特價還是出錯 | 紅色同時代表特價與錯誤，色彩語意（color semantics）重疊；先補一個說明入口，降低誤讀。原話：長輩看不懂紅色是特價還是出錯 |
| The page feels crowded | Information density is high for a first visit; more white space between the groups. Their words: "the page feels crowded" |

## The Terms

The usual pairs. The plain words are examples of how people say it, not the only way.

| Plain words | Term | Its meaning, for the first time |
| --- | --- | --- |
| 太搶眼、跟主按鈕打架、不知道要按哪個 / it competes, which one do I press | 視覺層級（visual hierarchy）；主要／次要操作（primary / secondary action） | 一眼看出先看什麼、先按什麼 |
| 找不到、藏太深、沒人看到 / nobody sees it, buried | 可發現性（discoverability）；可見性（visibility） | 不用找就看得到 |
| 太擠、塞太多、看了很累 / crowded, busy | 資訊密度（information density）；留白（white space） | 一個畫面放多少東西；東西之間空出來的地方 |
| 第一眼不知道看哪裡 / nothing stands out | 視覺焦點（focal point）；掃視路徑（scanning path） | 眼睛先落在哪、接著往哪走 |
| 字太小、看不清楚 / hard to read | 可讀性（readability）；對比（contrast） | 字和底色分得夠開、夠大 |
| 按鈕太小、點不到 / hard to tap | 觸控目標（touch target） | 手指能穩穩按到的範圍 |
| 按了不知道有沒有反應 / did it work? | 操作回饋（feedback）；系統狀態可見性 | 按下去之後畫面讓人知道收到了 |
| 每頁長得不一樣、按鈕有好幾種 / everything looks different | 一致性（consistency） | 同一件事在每個地方長得一樣 |
| 紅色是特價還是錯誤 / the color means two things | 色彩語意（color semantics） | 一個顏色只代表一種意思 |
| 要點好多下、步驟太多 / too many steps | 操作路徑（task flow）；步驟數 | 完成一件事要經過的畫面和點擊 |
| 不知道自己在哪、回不去 / lost | 導覽（navigation）；定位感（wayfinding） | 隨時知道在哪、怎麼回去 |
| 什麼都沒有的時候很怪 / blank screen | 空狀態（empty state） | 還沒有內容時畫面說什麼、引導去哪 |
| 等很久不知道在幹嘛 / is it loading? | 載入狀態（loading state） | 等待時讓人知道正在進行 |
| 選項太多、不知道選哪個 / too many choices | 選擇負荷（choice overload） | 選項一多就難以決定 |
| 長輩看不懂、要想很久 / hard to understand | 認知負荷（cognitive load）；可及性（accessibility） | 看懂要花的力氣；不同能力的人都能用 |
| 字太多、看不完 / too much text | 文案精簡；漸進揭露（progressive disclosure） | 先給最需要的，其餘需要時再展開 |
| 跟別的 app 不一樣、不習慣 / not what I expect | 心智模型（mental model）；平台慣例 | 使用者以為它會怎麼運作 |
| 動畫太花、晃來晃去 / too much motion | 動效的目的性（purposeful motion） | 每個動態都在說明一件事 |
| 不夠高級、看起來很便宜 / looks cheap | 視覺精緻度（visual polish）：字重、間距、層次（elevation）的細節 | 細節是否一致而講究 |
| 太單調、沒記憶點 / bland | 品牌識別（brand identity）；標誌性元素（signature element） | 讓人記得這個產品的那一個特徵 |
