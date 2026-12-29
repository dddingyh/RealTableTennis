# 人物素材来源和授权

| 文件 | 来源 | 授权 | 改动 |
|---|---|---|---|
| `real/*.glb` | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)：Sports_Male_02 / 03 / 04、Sports_Female_02 | MIT，见 `LICENSE.rocketbox` | 转成 GLB、压缩贴图和几何、重画球衣（去掉原来的虚构赞助商和号码） |
| `real/crowd.webp` | Microsoft Rocketbox：Adults 系列 13 人 | MIT | 摆成坐姿后渲染成图片 |
| `anime/looper.vrm`、`speed.vrm` | VRoid Studio 示例模型 HairSample_Male、Sakurada Fumiriya（pixiv） | CC0 | 压缩贴图；游戏里给上衣染色 |
| `anime/chopper.vrm` | VRM1_Constraint_Twist_Sample，(c) 2022 pixiv Inc. | [VRM Public License 1.0](https://vrm.dev/licenses/1.0/)，允许修改和再分发 | 同上 |
| `anime/tricky.vrm` | VRoid Studio 示例模型 AvatarSample_C（VRoid / pixiv） | [VRoid 示例模型使用条件](https://vroid.pixiv.help/hc/en-us/articles/4402394424089) | 压缩贴图 |
| `anime/students.webp` | VRoid Studio 示例模型 Sendagaya Shino（CC0）、AvatarSample_A（同上使用条件） | 见左 | 摆姿势后渲染成图片 |

授权信息取自模型文件内的元数据和 [madjin/vrm-samples](https://github.com/madjin/vrm-samples) 的说明。
AvatarSample_A / C 的使用条件网页没有逐条核对过，正式商用前请打开确认，或换成 CC0 的模型。
真实风的球台、地胶、看台光影和球拍由 `tools/blender/table.py` 用 Blender 生成和烘焙；日漫风场馆由本仓库代码生成。处理脚本在 `tools/assets/`。

## Olympic hall (first-person version)

No photograph is part of the game. The hall (`assets/final`, built by `tools/blender/show_court.py`) was measured in these pictures, and the two grips (`src/view/art/grips.js`) were read off them:

- "Matchs de 32e de finale - Tennis de table Jeux Olympiques 2024 - Paris Arena Sud - 2024-07-29" (01 - 15) and "Match Yuan x Bello" (04, 05), Wikimedia Commons, CC BY 4.0: https://commons.wikimedia.org/wiki/Category:Table_tennis_at_the_2024_Summer_Olympics_%E2%80%93_Men%27s_singles
- "Cpen fh bh.png", "TT-Griffhaltung JapPenholder VH k.jpg", "Imp.cinese1-3.JPG", "Imp.europea1-2.JPG", Wikimedia Commons: https://commons.wikimedia.org/wiki/Category:Table_tennis_bats

Words and patterns on the cloth are our own; Olympic rings, event logos and sponsors are left out on purpose.

### Semi-final evening (`assets/semi`)

Built by the same script (`show_court.py ... night`). Table, base, fence, end wall and floor were measured in press photographs of the last rounds, looked at for reference only; none of them is in this repository or in the game:
Xinhua, 2 August 2024 (semi-final): http://www.news.cn/sports/20240802/be6bbc8e1c3543cebbd46f085e464efd/c.html · Xinhua, 5 August 2024 (with pictures of the quarter-final of 1 August): http://www.news.cn/sports/20240805/0402070ad6764ae5bf4f273e856a8e57/c.html
Side stands and the width of the court are not visible in them and are our assumption.

## Opponents of the show court (`assets/pro`) and how they move

- Strokes (`src/view/art/clips.js`): taken from **LATTE-MV** (Etaat, Kalaria, Rahmanian, Sastry, UC Berkeley, 2025), 3D poses reconstructed from recordings of professional matches, Apache License 2.0, https://huggingface.co/datasets/ember-lab-berkeley/LATTE-MV . Changed: cut into strokes, sorted, averaged with their nearest neighbours, reduced to 17 joints. No single player's stroke is shown.
- Bodies, skins, eyes, hair: MakeHuman system assets and "toigo_light_skin_male_bronze" (MargaretToigo), CC0. Shirt: "namuhekam_male_polo_shirt" (namuhekam), CC0. Shorts: "mindfront_male_swimming_trunks_01" (Mindfront), CC BY. Shoes: "punkduck_tennis_shoes" (punkduck), CC BY. All from https://static.makehumancommunity.org/assets/assetpacks.html
- Changed by `tools/blender/athlete.py`: cloth draped by simulation, own kit designs, colours. The faces are generic; the four players and their names are invented.
