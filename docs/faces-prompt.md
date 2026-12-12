# 人物头像图集

内置 ImageGen 生成的原图保存在 `public/faces.png`，大小为 1254 × 1254 像素，无透明背景。头像按行排列，每行从左到右，编号从 0 开始。

| 行 | 第一列 | 第二列 | 第三列 | 第四列 |
| --- | --- | --- | --- | --- |
| 1 | 0 裴野 | 1 白栀 | 2 石大有 | 3 沈雁回 |
| 2 | 4 胡三魁 | 5 范承泽 | 6 老船夫 | 7 老妇 |
| 3 | 8 书生 | 9 村妇 | 10 浓须男子 | 11 簪花女子 |
| 4 | 12 狐妖 | 13 鹿妖 | 14 鹤妖 | 15 鱼妖 |

每格约 313.5 像素。网页可用 `background-size: 400% 400%`，横纵定位分别取 0%、33.333333%、66.666667% 或 100%。若按整数像素切图，请分别计算每条分界线，避免累积舍入误差。

## 生成提示词全文

```text
Use case: stylized-concept
Asset type: One square sprite atlas for an original Chinese wuxia fantasy game, 4 rows x 4 columns, exactly sixteen square head-and-shoulder portraits, full bleed edge to edge, intended for automatic slicing at 25%, 50% and 75% in both axes. Render at high resolution.
Composition: Each individual face is centered in its own equal square. Keep the eyes around halfway down each tile, show most hair and tops of shoulders, shoulders cropped cleanly by the tile bottom. A circular crop centered in any square should retain the whole face. All sixteen cells touch, no gutters, no margins, no borders and no visible grid lines. Do not draw circular masks. No overlap between adjacent cells. No text at all.
Art direction: 精致手绘国风江湖人物群像，水墨设色，工笔勾勒眉眼，发丝笔锋飞动，衣褶以大块墨色和水痕概括。温暖米色宣纸底，各格轻微淡墨晕染，深青、朱砂、古金点染，皮肤保留自然血色和明暗。表情生动含蓄，人物辨识度极高，脸型、五官、角度、年龄、衣着各有不同。保持十六格画风、取景尺度一致。古代中国，全部原创人物。
Exact order from left to right in each row, one face per tile. Names and numbers are instructions only, never paint them.
ROW 1: ① 裴野，19岁江边男船夫，麦色皮肤，乱发用朱红布高束，俊秀神气，微微挑眉笑，青黑粗布衣。② 白栀，26岁染坊女当家，乌发利落盘起，一支素簪，青衣，沉着慧黠。③ 石大有，20岁壮实开朗的男船工，方脸，靛蓝布条束额，笑出白牙。④ 沈雁回，22岁女行走，端正清冷，利落高马尾，眉心一点鲜明朱砂，深色红领行装。
ROW 2: ① 胡三魁，富态壮年男商贾，圆脸，深酒红锦帽，金线衣领，八字胡，精明笑眼。② 范承泽，清瘦中年男文官，黑色古代官帽，青袍，短须，神色严谨。③ 饱经风霜的老船夫，斗笠边缘，蓬乱灰白髭须，面上深纹。④ 慈祥年长老妇，银发盘髻，笑纹，褐色粗布衣。
ROW 3: ① 成年男子，清秀书生，青灰方巾，神情好奇。② 成年女子，朴实村妇，赭红碎花头巾，圆润脸庞，笑容明朗。③ 成年男子，浓眉阔脸，络腮短胡，褐布扎发，沉稳严肃。④ 成年女子，细长眉眼，乌发侧髻，白色小花，淡青衣领，略带忧思。
ROW 4: Four clearly different anthropomorphic animal spirits in ancient Chinese robes, expressive animal faces. ① 狐妖，赤狐脸，尖耳，蓬松红白皮毛，琥珀眼，狡黠。② 鹿妖，温润梅花鹿脸，优雅小鹿角，浅褐斑纹，青金衣。③ 鸟妖，白鹤脸，红色丹顶，黑白羽毛，修长鸟喙，飘逸。④ 鱼妖，青碧鱼脸，扇形鱼鳍耳，细密金色鱼鳞，灵动神秘。
Avoid: any lettering, numbers, signatures, seals, logo, watermarks, drawn frames, separator rules, modern clothing, photorealism, 3D, chibi, repeated faces, scenery. Only the square 4 × 4 sprite atlas.
```
