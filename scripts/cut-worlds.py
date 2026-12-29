"""Cut each print into the pieces its world is built from (src/crew/world).

Reads the five supplied prints, writes for each one
  public/images/worlds/<id>-print.webp   the print without its white paper
  public/images/worlds/<id>-cutouts.webp every object, packed into one sheet
and src/crew/world/scenes.json, which says where each cutout sits in the print
and how deep. Nothing is drawn or invented here: every pixel is the print's.

For the walk into the print it also writes
  public/images/worlds/<id>-whole.webp   all of the print, its lettering and
                                         every loose little thing included
  public/images/worlds/<id>-lift.webp    where the cutouts leave it (red), and
                                         the inside of the doorway you go in
                                         through (green)
With --lift it writes only those two.

  python scripts/cut-worlds.py [--lift] [preview-dir]

Needs opencv-python, numpy and Pillow. Coordinates are the print's own pixels.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DROPS = ROOT / "public/images/drops"
OUT = ROOT / "public/images/worlds"
SHEET = 2048
PAPER = (253, 253, 253)
PINK = (252, 48, 160)

# Shapes: ("E", cx, cy, rx, ry) an ellipse; ("P", points) a polygon;
# ("F", points or box) a region whose paper is flooded away up to the ink;
# ("A", points) the same, but anything that isn't ink floods (busy grounds).
E = lambda x, y, r, ry=None: ("E", x, y, r, ry or r)
P = lambda *pts: ("P", pts)
A = lambda *pts: ("A", pts)


def F(*a, bg=PAPER):
    return ("F", a if isinstance(a[0], tuple) else ((a[0], a[1]), (a[2], a[1]), (a[2], a[3]), (a[0], a[3])), bg)


mirror = lambda pts: tuple((670 - x, y) for x, y in pts)
PILLAR = ((152, 205), (187, 205), (187, 222), (182, 230), (181, 290), (184, 345), (184, 380), (183, 430), (186, 445), (186, 500), (183, 520), (184, 560), (180, 620), (180, 715), (185, 728), (185, 755), (180, 766), (152, 766), (150, 730), (153, 715), (157, 690), (155, 600), (152, 550), (151, 480), (150, 440), (153, 425), (153, 380), (151, 330), (154, 240), (151, 222))

# name: (shape or [shapes joined], depth[, shape cut away])
WORLDS = {
    "mind-01": {
        "art": "crew-new-options/art/time-doesnt-exist-here.webp",
        "portal": (335, 452),
        "cuts": {
            "title": (F((20, 20), (645, 20), (645, 182), (600, 178), (520, 128), (430, 110), (230, 110), (152, 132), (60, 178), (20, 172)), 1.0),
            "frame": ([
                P((138, 162), (142, 151), (175, 138), (230, 127), (335, 122), (440, 127), (500, 138), (528, 151), (531, 163), (531, 183), (520, 196), (518, 218), (485, 218), (481, 206), (470, 196), (430, 187), (335, 180), (240, 187), (200, 196), (190, 206), (186, 218), (152, 218), (151, 198), (138, 185)),
                P(*PILLAR), P(*mirror(PILLAR)),
                P((138, 755), (152, 745), (186, 745), (192, 752), (230, 764), (335, 769), (440, 764), (478, 752), (486, 745), (518, 745), (530, 755), (532, 782), (500, 799), (430, 811), (335, 816), (235, 812), (170, 800), (138, 785)),
            ], 1.12),
            "tag-min": (P((224, 172), (235, 174), (247, 187), (240, 229), (206, 222), (212, 183)), 1.12),
            "tag-hrs": (P((498, 775), (510, 773), (527, 815), (505, 824), (493, 787)), 1.12),
            "clock-mint": (F(256, 193, 334, 247, bg=PINK), 2.1),
            "clock-red": (F(385, 218, 467, 278, bg=PINK), 1.7),
            "planet": (F(343, 198, 393, 228, bg=PINK), 3.0),
            "moon": (F(205, 231, 228, 256, bg=PINK), 2.6),
            "controller": (F(215, 248, 276, 301, bg=PINK), 1.5),
            "notepad": (P((223, 329), (261, 310), (266, 308), (271, 310), (270, 325), (279, 344), (245, 364), (240, 360)), 1.9),
            "dreamer": (F((288, 262), (300, 244), (340, 240), (372, 250), (382, 275), (390, 295), (386, 315), (383, 345), (376, 352), (362, 377), (340, 368), (318, 361), (305, 352), (285, 342), (274, 310), (276, 285), bg=PINK), 2.4),
            "skateboard": (P((366, 385), (372, 377), (424, 333), (436, 331), (441, 338), (441, 350), (439, 362), (432, 366), (425, 362), (401, 386), (398, 396), (390, 396), (387, 391), (372, 393)), 1.6),
            "clock-white": (E(287, 393, 14), 2.8),
            "todo": (P((253, 558), (298, 557), (299, 612), (271, 611), (253, 614)), 2.0),
            "books": (P((224, 614), (270, 611), (306, 617), (312, 630), (305, 642), (306, 655), (302, 676), (290, 682), (224, 679), (221, 662), (222, 645), (228, 636)), 1.6),
            "waiter": (P((309, 577), (313, 560), (330, 550), (350, 549), (372, 555), (383, 568), (385, 590), (379, 604), (382, 617), (375, 632), (379, 663), (355, 665), (340, 661), (322, 660), (321, 640), (313, 612), (306, 596)), 2.3),
            "calendar": (P((390, 588), (414, 587), (416, 581), (421, 587), (444, 588), (444, 646), (387, 641)), 1.75),
            "clock-melt": (P((381, 667), (400, 665), (425, 668), (441, 681), (443, 700), (438, 725), (428, 738), (415, 738), (407, 725), (405, 705), (402, 688), (385, 680)), 1.4),
        },
        "drift": ["clock-mint", "controller", "books", "clock-red", "planet", "clock-melt", "skateboard", "dreamer", "moon", "calendar", "notepad", "clock-white", "todo", "waiter"],
    },
    "mind-02": {
        "art": "psychedelic-minds/print-plates/02-life-in-scroll-dtg-back-print.webp",
        "portal": (338, 377),
        "cuts": {
            "title": (F((20, 20), (655, 20), (655, 250), (590, 218), (540, 188), (440, 180), (350, 165), (210, 188), (120, 215), (20, 250)), 1.0),
            "figure": (P((170, 522), (174, 502), (190, 487), (215, 483), (233, 492), (245, 515), (247, 545), (258, 549), (295, 543), (338, 527), (366, 493), (393, 462), (401, 445), (404, 420), (415, 404), (440, 410), (441, 425), (433, 473), (410, 473), (385, 505), (352, 548), (300, 583), (303, 610), (299, 640), (290, 665), (299, 688), (285, 702), (262, 690), (240, 680), (250, 700), (257, 726), (250, 727), (235, 712), (205, 672), (180, 638), (168, 610), (172, 592), (200, 578), (206, 562), (185, 552), (174, 540)), 1.35),
            "paris": (P((472, 279), (517, 273), (526, 328), (479, 335)), 1.5),
            "giza": (P((513, 321), (553, 326), (543, 376), (500, 364)), 1.8),
            "beach": (P((486, 359), (525, 375), (511, 421), (470, 399)), 2.2),
            "city": (P((457, 387), (492, 406), (467, 452), (433, 431)), 2.7),
            "eye-a": (E(86, 422, 16), 2.2),
            "eye-b": (E(125, 480, 25.5), 1.7),
            "eye-c": (E(566, 490, 24.5), 1.9),
            "eye-d": (E(606, 455, 16.5), 2.5),
            "eye-e": (E(392, 564, 18.5), 2.4),
            "eye-f": (E(461, 577, 23), 2.0),
            "eye-g": (E(280, 716, 22), 1.6),
            "eye-h": (E(543, 576, 54, 47), 1.5),
            "eye-i": (E(284, 806, 34, 29), 1.12),
            "eye-j": (E(196, 797, 29.5, 28.5), 1.2),
            "eye-k": (E(435, 803, 20.5), 1.25),
            "eye-l": (E(344, 765, 60, 51), 1.3),
            "clock-melt": (P((106, 634), (120, 626), (145, 630), (175, 645), (192, 665), (196, 690), (198, 715), (190, 735), (186, 779), (180, 779), (177, 740), (168, 748), (163, 745), (162, 720), (160, 700), (150, 680), (130, 660), (108, 648)), 1.25),
            "tv": (P((592, 506), (610, 508), (612, 503), (630, 511), (654, 521), (652, 545), (640, 563), (625, 558), (585, 544)), 1.45),
            "drone": (P((23, 500), (50, 491), (72, 480), (88, 479), (87, 487), (78, 496), (83, 512), (72, 516), (70, 522), (55, 520), (52, 508), (24, 508)), 1.6),
        },
        "drift": ["eye-b", "paris", "eye-h", "clock-melt", "eye-c", "giza", "eye-f", "tv", "eye-l", "beach", "eye-a", "city", "eye-i", "drone", "eye-j"],
    },
    "mind-03": {
        "art": "crew-new-options/art/unfinished-evolution.webp",
        "portal": (335, 452),
        "cuts": {
            "title": ([F((548, 168), (600, 160), (628, 160), (628, 252), (612, 296), (596, 290), (560, 284), (548, 260)), A((48, 20), (628, 20), (628, 252), (600, 296), (560, 290), (528, 276), (440, 258), (330, 244), (255, 262), (140, 280), (88, 300), (76, 340), (48, 338))], 1.0),
            "figure": (P((300, 540), (318, 528), (345, 516), (366, 520), (371, 540), (366, 570), (358, 585), (375, 594), (410, 585), (415, 560), (408, 548), (390, 548), (380, 500), (384, 488), (398, 486), (405, 508), (418, 515), (428, 550), (440, 590), (440, 602), (425, 615), (395, 626), (382, 690), (384, 742), (375, 748), (340, 749), (292, 744), (290, 690), (286, 650), (281, 690), (275, 742), (253, 740), (252, 700), (258, 640), (270, 618), (305, 598), (312, 585), (301, 560)), 1.3),
            "tv-headphones": (P((146, 333), (186, 308), (160, 281), (193, 302), (203, 268), (205, 300), (250, 292), (271, 370), (268, 380), (185, 402), (158, 395), (144, 340)), 1.7),
            "tv-skate": (P((281, 278), (328, 275), (311, 248), (342, 270), (366, 247), (352, 274), (404, 276), (404, 358), (398, 364), (287, 364), (281, 358)), 2.0),
            "tv-painter": (P((432, 296), (534, 325), (534, 340), (518, 400), (505, 402), (420, 372), (413, 360)), 1.6),
            "tv-game": (P((66, 400), (97, 386), (187, 411), (186, 425), (170, 495), (160, 498), (60, 470), (55, 452)), 1.4),
            "tv-chef": (P((486, 416), (586, 396), (605, 402), (612, 422), (619, 468), (612, 482), (505, 496), (499, 490)), 1.45),
            "tv-bars": (P((66, 533), (175, 502), (193, 556), (190, 563), (105, 604), (92, 604), (80, 575), (64, 552)), 1.25),
            "tv-ball": (P((500, 502), (592, 527), (605, 545), (603, 560), (585, 600), (575, 602), (487, 565), (484, 556)), 1.3),
            "tv-camera": (P((189, 425), (262, 403), (273, 445), (270, 452), (210, 472), (198, 468)), 2.5),
            "tv-old": (P((283, 385), (298, 378), (342, 378), (345, 428), (335, 434), (285, 432)), 3.2),
            "tv-guitar": (P((404, 390), (474, 397), (475, 432), (470, 448), (400, 440), (398, 432)), 2.8),
            "bubble": (P((238, 561), (290, 561), (292, 572), (299, 577), (291, 582), (290, 595), (238, 597), (234, 590), (234, 566)), 1.2),
            "loading": (P((270, 776), (399, 776), (399, 790), (270, 790)), 1.1),
            "cube-b": (F(602, 313, 622, 333), 1.8),
            "cube-c": (F(594, 348, 614, 369), 2.1),
        },
        "drift": ["tv-skate", "tv-game", "tv-chef", "cube-b", "tv-bars", "tv-guitar", "bubble", "tv-ball", "tv-headphones", "cube-c", "tv-painter", "tv-camera", "tv-old"],
    },
    "mind-04": {
        "art": "psychedelic-minds/print-plates/04-lost-in-the-frequency-dtg-back-print.webp",
        "portal": (368, 372),
        "cuts": {
            "title": (F((30, 20), (655, 20), (655, 185), (620, 182), (560, 152), (480, 135), (430, 112), (200, 115), (130, 148), (60, 184), (30, 188)), 1.0),
            "head": (F((138, 400), (141, 330), (150, 270), (195, 210), (250, 178), (340, 170), (430, 182), (505, 245), (552, 350), (552, 500), (522, 585), (466, 590), (475, 650), (458, 735), (440, 743), (434, 790), (530, 828), (212, 828), (272, 806), (291, 780), (287, 752), (274, 728), (268, 655), (205, 640), (180, 520), (138, 480)), 1.25,
                     P((345, 225), (400, 245), (440, 275), (465, 320), (475, 370), (470, 385), (440, 410), (424, 450), (414, 500), (410, 522), (396, 532), (384, 525), (376, 503), (352, 488), (340, 460), (327, 430), (302, 405), (287, 375), (284, 340), (292, 300), (312, 260))),
            "stairs": (P((318, 400), (342, 400), (399, 519), (399, 526), (384, 526), (375, 498), (352, 482)), 1.7),
            "vinyl-a": (F(48, 254, 145, 317), 1.8),
            "vinyl-b": (F(40, 495, 148, 562), 1.5),
            "eye": (F(492, 155, 586, 246), 1.5),
            "disco": (F(533, 255, 634, 325), 1.9),
            "cassette": (F(524, 540, 626, 641), 1.45),
            "cd": (F((70, 586), (186, 586), (186, 700), (100, 700), (95, 680), (70, 655)), 1.6),
            "city-left": (F((50, 828), (50, 770), (110, 735), (155, 705), (240, 722), (289, 750), (289, 780), (270, 800), (210, 827)), 1.15),
            "city-right": (F((437, 800), (436, 740), (468, 738), (480, 678), (500, 678), (518, 712), (560, 712), (612, 775), (612, 828), (532, 826)), 1.15),
            "note-a": (F(270, 133, 299, 166), 2.4),
            "note-b": (F(420, 137, 443, 166), 2.2),
            "note-c": (F(599, 211, 632, 248), 1.7),
            "note-d": (F(146, 545, 176, 580), 2.0),
            "note-e": (F(511, 632, 541, 667), 1.9),
            "star-a": (F(333, 117, 370, 156), 2.6),
            "star-b": (F(448, 153, 480, 188), 2.1),
            "star-c": (F(608, 320, 646, 362), 1.6),
            "star-d": (F(32, 325, 70, 366), 1.6),
            "star-e": (F(208, 667, 246, 708), 1.4),
        },
        "drift": ["vinyl-a", "note-a", "disco", "cassette", "star-a", "eye", "cd", "note-c", "vinyl-b", "star-c", "note-d", "stairs", "note-b", "star-e", "note-e"],
    },
    "mind-05": {
        "art": "crew-new-options/art/too-many-tabs.webp",
        "portal": (388, 232),
        "flatten": 8,
        "cuts": {
            "title": (F((75, 55), (595, 55), (595, 250), (560, 245), (470, 195), (430, 156), (210, 160), (170, 212), (110, 246), (75, 240)), 1.0),
            "head": (P((247, 567), (260, 558), (310, 554), (350, 552), (373, 521), (376, 518), (398, 556), (430, 562), (437, 572), (438, 600), (432, 625), (431, 650), (420, 664), (410, 690), (400, 725), (392, 735), (395, 760), (370, 772), (335, 777), (300, 770), (286, 760), (280, 740), (262, 725), (250, 700), (250, 680), (240, 660), (230, 640), (232, 615), (239, 600), (233, 590)), 1.1),
            "arch": (P((347, 293), (349, 225), (347, 213), (355, 193), (370, 174), (388, 161), (408, 174), (425, 195), (431, 215), (430, 293), (417, 296), (413, 285), (413, 230), (406, 203), (388, 181), (371, 203), (361, 235), (361, 293)), 1.6),
            "round-door": (P((205, 240), (210, 215), (225, 195), (250, 183), (275, 183), (300, 195), (316, 220), (318, 245), (312, 268), (300, 281), (262, 274), (230, 280), (212, 265)), 1.9),
            "porthole": (P((152, 350), (160, 320), (180, 309), (200, 312), (213, 326), (222, 314), (240, 303), (262, 301), (285, 308), (305, 325), (313, 350), (310, 375), (295, 395), (275, 405), (250, 406), (230, 398), (213, 378), (205, 393), (190, 403), (170, 397), (157, 380)), 1.45),
            "keyhole": (P((393, 330), (400, 308), (415, 297), (432, 294), (455, 301), (470, 320), (471, 338), (461, 353), (466, 378), (470, 404), (395, 403), (403, 370), (406, 353), (396, 345)), 1.75),
            "beach-house": (P((188, 440), (240, 404), (293, 441), (286, 448), (285, 525), (240, 526), (200, 531), (198, 446)), 1.3),
            "fridge": (P((384, 437), (392, 430), (432, 425), (460, 432), (500, 434), (505, 450), (506, 475), (505, 555), (498, 558), (460, 545), (405, 552), (384, 540)), 1.35),
            "stairs-high": (P((258, 277), (299, 277), (394, 385), (398, 400), (370, 414), (310, 330)), 1.65),
            "stairs-yellow": (P((283, 516), (345, 450), (372, 420), (395, 404), (428, 404), (380, 452), (370, 468), (298, 538)), 1.5),
            "stairs-low": (P((300, 538), (368, 466), (382, 470), (378, 500), (318, 562)), 1.4),
            "loading": (F(430, 660, 530, 736), 1.15),
            "hourglass": (F(170, 635, 227, 707), 1.3),
            "planet-pink": (F(178, 594, 222, 621), 1.7),
            "planet-mint": (F(156, 619, 186, 640), 2.0),
            "cloud-a": (P((413, 251), (420, 243), (428, 242), (432, 234), (440, 232), (447, 226), (456, 225), (465, 229), (471, 239), (480, 239), (486, 247), (493, 252), (491, 260), (430, 261), (418, 258)), 2.1),
            "cloud-b": (P((455, 411), (462, 404), (470, 403), (475, 396), (484, 391), (495, 391), (503, 396), (507, 404), (517, 404), (529, 413), (527, 420), (458, 420)), 1.6),
            "cloud-c": (P((152, 480), (158, 472), (165, 470), (170, 461), (180, 457), (191, 459), (197, 466), (197, 485), (154, 485)), 1.6),
            "cloud-d": (F(191, 535, 246, 560), 1.25),
            "star-a": (F(452, 602, 480, 630), 1.8),
            "star-b": (F(472, 628, 498, 655), 1.5),
            "star-c": (F(218, 705, 242, 733), 1.4),
        },
        "drift": ["round-door", "cloud-a", "keyhole", "hourglass", "fridge", "star-a", "porthole", "loading", "cloud-b", "beach-house", "planet-pink", "stairs-yellow", "star-b", "arch", "cloud-d"],
    },
}


# The way in: the inside of a place drawn in the print, up to its own edge.
DOORS = {
    # The glass.
    "mind-01": P((335, 186), (265, 190), (196.5, 205), (196.5, 295), (205, 322.5), (222.5, 352.5), (246.5, 380), (271, 401), (292.5, 422.5), (307.5, 447.5), (311, 470), (307.5, 490), (292.5, 510), (267.5, 532.5), (235, 565), (215, 595), (202.5, 630), (197.5, 670), (197.5, 710), (202.5, 740), (220, 752.5), (280, 762.5), (335, 764), (390, 762.5), (450, 752.5), (467.5, 740), (472.5, 710), (472.5, 670), (467.5, 630), (455, 595), (435, 565), (402.5, 532.5), (377.5, 510), (362.5, 490), (359, 470), (362.5, 447.5), (377.5, 422.5), (399, 401), (423.5, 380), (447.5, 352.5), (465, 322.5), (473.5, 295), (473.5, 205), (405, 190)),
    # The whirlpool.
    "mind-02": P((325, 199), (285, 195), (255, 210), (215, 240), (185, 287.5), (162.5, 330), (155, 380), (167.5, 440), (190, 490), (245, 545), (300, 545), (350, 557.5), (400, 542.5), (440, 522.5), (472.5, 502.5), (505, 465), (517.5, 430), (520, 380), (515, 335), (492.5, 295), (465, 255), (430, 220), (380, 196), (350, 191)),
    # The white middle of the ring of TVs.
    "mind-03": E(336.5, 385, 128),
    # The record inside the head.
    "mind-04": WORLDS["mind-04"]["cuts"]["head"][2],
    # The night behind the arch.
    "mind-05": P((361, 294), (361, 235), (371, 204), (388, 182), (406, 204), (413, 230), (413, 294)),
}
# Sound waves drawn in black on the paper, as parts of the print's size.
WAVES = {"mind-04": ((0.02, 0.36, 0.205, 0.545), (0.822, 0.36, 0.98, 0.545))}
# The doorway's own frame: it stays in the print.
STAYS = {"arch"}


# White that is paper showing through (letter holes, gaps), not a drawn colour.
SEE_THROUGH = {"title": 120, "note": 120, "vinyl": 300, "eye": 1500}


def flatten(rgb, strength):
    """Even out compression noise and the faint watermark; keep the ink."""
    return cv2.pyrMeanShiftFiltering(rgb, 5, strength)


def enlarge(rgb, scale):
    h, w = rgb.shape[:2]
    big = cv2.resize(rgb, (round(w * scale), round(h * scale)), interpolation=cv2.INTER_CUBIC)
    soft = cv2.GaussianBlur(big, (0, 0), scale * 0.55)
    return np.clip(big.astype(np.float32) * 1.9 - soft.astype(np.float32) * 0.9, 0, 255).astype(np.uint8)


def flood(rgb, region, passable):
    """Everything reachable from the region's rim through passable pixels."""
    inside = region > 0
    rim = inside & (cv2.erode(region, np.ones((3, 3), np.uint8)) == 0)
    go = (inside & passable).astype(np.uint8)
    count, labels = cv2.connectedComponents(go, connectivity=4)
    touched = np.unique(labels[rim & (go > 0)])
    return np.isin(labels, touched[touched > 0])


def crumbs(mask, least):
    """Keep only pieces at least this share of the biggest one."""
    _, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    keep = stats[:, 4] >= least * stats[1:, 4].max()
    keep[0] = False
    return np.where(keep[labels], mask, 0).astype(np.uint8)


def trim(rgb, mask, s, reach=9):
    """Drop slivers of the neighbours: light areas that hug the rim, shut out by ink."""
    light = ((rgb.max(axis=2) > 80) & (mask > 0)).astype(np.uint8)
    depth = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(light, connectivity=4)
    deepest = np.zeros(count)
    np.maximum.at(deepest, labels.ravel(), depth.ravel())
    shallow = np.full(count, np.inf)
    np.minimum.at(shallow, labels.ravel(), depth.ravel())
    goes = (shallow <= 2.5) & (deepest < reach * s) & (stats[:, 4] < 0.06 * (mask > 0).sum())
    goes[0] = False
    out = mask.copy()
    out[goes[labels]] = 0
    # The ink that only bordered what was dropped goes with it.
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * s + 1, 2 * s + 1))
    return crumbs(cv2.morphologyEx(out, cv2.MORPH_OPEN, kernel), 0.02)


def polygon(shape, pts, s):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.round(np.array(pts, np.float32) * s).astype(np.int32)], 255)
    return m


def mask_of(rgb, shape, s):
    """A shape's mask on the enlarged print (s = its scale)."""
    size = rgb.shape[:2]
    if isinstance(shape, list):
        return np.maximum.reduce([mask_of(rgb, one, s) for one in shape])
    if shape[0] == "E":
        m = np.zeros(size, np.uint8)
        _, x, y, rx, ry = shape
        cv2.ellipse(m, (round(x * s), round(y * s)), (round(rx * s), round(ry * s)), 0, 0, 360, 255, -1)
        return m
    m = polygon(size, shape[1], s)
    if shape[0] == "P":
        # Hand-placed corners: round them so nothing looks cut with scissors.
        m = np.where(cv2.GaussianBlur(m, (0, 0), s * 1.1) > 127, 255, 0).astype(np.uint8)
        return trim(rgb, m, s)
    light = rgb.max(axis=2) > 95
    if shape[0] == "A":
        # Close hairline gaps in the ink so the flood can't leak into a letter.
        passable = cv2.erode(light.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
        wet = flood(rgb, m, passable).astype(np.uint8)
        m[(cv2.dilate(wet, np.ones((9, 9), np.uint8)) > 0) & light] = 0
        return m
    else:
        away = np.linalg.norm(rgb.astype(np.float32) - np.array(shape[2], np.float32), axis=2)
        passable = light & (away < (26 if shape[2] == PAPER else 120))
    m[flood(rgb, m, passable)] = 0
    # Crumbs of the neighbours: keep what is a real part of the object.
    return crumbs(m, 0.015 if len(shape[1]) > 6 else 0.5)


def soften(mask, s):
    inner = cv2.erode(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    return cv2.GaussianBlur(inner, (0, 0), max(0.8, s * 0.3))


def pack(boxes):
    """Shelf packing; None when the sheet is too small."""
    x = y = shelf = 0
    spots = {}
    for name, (w, h) in sorted(boxes.items(), key=lambda b: -b[1][1]):
        w, h = w + 12, h + 12
        if x + w > SHEET:
            x, y, shelf = 0, y + shelf, 0
        if y + h > SHEET or w > SHEET:
            return None
        spots[name] = (x + 6, y + 6)
        x, shelf = x + w, max(shelf, h)
    return spots


def build(key, world, preview, only_lift):
    rgb = np.array(Image.open(DROPS / world["art"]).convert("RGB"))[:900]
    h, w = rgb.shape[:2]
    clean = flatten(rgb, world.get("flatten", 16))
    s = 3
    big = enlarge(clean, s)

    paper = mask_of(big, ("F", ((2, 4), (w - 2, 4), (w - 2, h - 4), (2, h - 4)), PAPER), s)
    whole = np.dstack([big, soften(paper, s)])
    if not only_lift:
        Image.fromarray(whole).resize((1024, 2048), Image.LANCZOS).save(OUT / f"{key}-print.webp", quality=80, method=6, alpha_quality=85)

    # The same without dropping the small things, which stand on their own.
    ink = np.linalg.norm(big.astype(np.float32) - np.array(PAPER, np.float32), axis=2) >= 26
    ground = polygon(big.shape[:2], ((2, 4), (w - 2, 4), (w - 2, h - 4), (2, h - 4)), s)
    every = np.where(flood(big, ground, ~ink), 0, ground).astype(np.uint8)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(every, connectivity=8)
    keep = stats[:, 4] >= 6 * s * s
    keep[0] = False
    every = np.where(keep[labels], every, 0).astype(np.uint8)
    # Paper inside the big letters shows through.
    lettering = cv2.dilate(mask_of(big, world["cuts"]["title"][0], s), np.ones((5, 5), np.uint8)) > 0
    white = (~(np.linalg.norm(big.astype(np.float32) - 253, axis=2) >= 40) & (every > 0)).astype(np.uint8)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
    inside = np.bincount(labels.ravel(), weights=lettering.ravel(), minlength=len(stats))
    gone = inside > 0.15 * stats[:, 4]
    gone[0] = False
    every[cv2.dilate(gone[labels].astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = 0
    # What is only black ink on the paper (the line at the foot, the sound
    # waves) could not be seen on the dark: it is printed in the paper's colour.
    _, labels, stats, _ = cv2.connectedComponentsWithStats(every, connectivity=8)
    light = big.min(axis=2) > 200
    drawn = np.bincount(labels.ravel(), weights=(~light).ravel(), minlength=len(stats))
    dark = np.bincount(labels.ravel(), weights=(big.max(axis=2) < 110).ravel(), minlength=len(stats))
    colour = np.bincount(labels.ravel(), weights=((big.max(axis=2).astype(int) - big.min(axis=2)) > 60).ravel(), minlength=len(stats))
    black = (dark > 0.5 * drawn) & (colour < 0.06 * drawn) & (stats[:, 3] < 0.045 * h * s)
    black[0] = False
    black = black[labels]
    # Those waves touch the headphones: the long black lines beside them.
    for x0, y0, x1, y1 in WAVES.get(key, ()):
        box = np.s_[int(y0 * h * s):int(y1 * h * s), int(x0 * w * s):int(x1 * w * s)]
        _, lines, sizes, _ = cv2.connectedComponentsWithStats((big[box].max(axis=2) < 150).astype(np.uint8), connectivity=8)
        long = sizes[:, 2] > 0.06 * w * s
        long[0] = False
        black[box] |= cv2.dilate(long[lines].astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    shown = soften(every, s)
    shown[black] = 255 - big.max(axis=2)[black]
    printed = np.where(black[..., None], np.uint8([243, 234, 215]), big).astype(np.uint8)
    all_of_it = np.dstack([printed, shown])
    Image.fromarray(all_of_it).resize((1024, 2048), Image.LANCZOS).save(OUT / f"{key}-whole.webp", quality=80, method=6, alpha_quality=85)

    parts = {}
    lifted = np.zeros(big.shape[:2], np.uint8)
    for name, (shape, depth, *away) in world["cuts"].items():
        m = mask_of(big, shape, s)
        for gone in away:
            m[mask_of(big, gone, s) > 0] = 0
        least = SEE_THROUGH.get(name.split("-")[0])
        if least and (key, name[:3]) != ("mind-02", "eye"):
            white = ((np.linalg.norm(big.astype(np.float32) - 253, axis=2) < 24) & (m > 0)).astype(np.uint8)
            _, labels, stats, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
            for i in np.nonzero(stats[1:, 4] >= least)[0] + 1:
                m[cv2.dilate((labels == i).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = 0
        if name not in STAYS:
            lifted = np.maximum(lifted, m)
        ys, xs = np.nonzero(m)
        x0, x1, y0, y1 = max(0, xs.min() - 3), min(m.shape[1], xs.max() + 4), max(0, ys.min() - 3), min(m.shape[0], ys.max() + 4)
        cut = np.dstack([big[y0:y1, x0:x1], soften(m, s)[y0:y1, x0:x1]])
        parts[name] = (Image.fromarray(cut), (x0 / s, y0 / s, (x1 - x0) / s, (y1 - y0) / s), depth)

    # The ink round a cutout goes with it, or its outline would stay behind.
    round_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * s + 3, 2 * s + 3))
    lifted = cv2.GaussianBlur(cv2.dilate(lifted, round_), (0, 0), s * 0.5)
    door = cv2.GaussianBlur(mask_of(big, DOORS[key], s) if DOORS[key][0] == "E" else polygon(big.shape[:2], DOORS[key][1], s), (0, 0), s * 0.6)
    lift = Image.fromarray(np.dstack([lifted, door, np.zeros_like(door)])).resize((512, 1024), Image.LANCZOS)
    lift.save(OUT / f"{key}-lift.webp", quality=70, method=6)
    if preview:
        ground = Image.new("RGBA", (w, h), (30, 60, 90, 255))
        gone = np.maximum(lifted, door)
        ground.alpha_composite(Image.fromarray(np.dstack([printed, np.minimum(shown, 255 - gone)])).resize((w, h), Image.LANCZOS))
        ground.convert("RGB").save(Path(preview) / f"{key}-lift.png")
        ground = Image.new("RGBA", (w, h), (20, 14, 30, 255))
        ground.alpha_composite(Image.fromarray(all_of_it).resize((w, h), Image.LANCZOS))
        ground.convert("RGB").save(Path(preview) / f"{key}-whole.png")
        Image.fromarray(rgb).save(Path(preview) / f"{key}-given.png")
    if only_lift:
        print(key, [round((OUT / f"{key}-{n}.webp").stat().st_size / 1024) for n in ("whole", "lift")], "KB")
        return None

    # Small things are seen from close by, so they keep more pixels.
    shrink = 1.0
    while True:
        boxes = {}
        for name, (image, (_, _, pw, ph), _) in parts.items():
            keep = shrink * min(1.0, max(0.5, (150 / max(pw, ph)) ** 0.45))
            boxes[name] = (max(8, round(image.width * keep)), max(8, round(image.height * keep)))
        spots = pack(boxes)
        if spots:
            break
        shrink *= 0.97
    sheet = Image.new("RGBA", (SHEET, SHEET), (0, 0, 0, 0))
    cutouts = {}
    for name, (image, (px, py, pw, ph), depth) in parts.items():
        bw, bh = boxes[name]
        sx, sy = spots[name]
        sheet.paste(image.resize((bw, bh), Image.LANCZOS), (sx, sy))
        cutouts[name] = {
            # In the print, one unit tall, centred, y up.
            "at": [round((px + pw / 2 - w / 2) / h, 4), round((h / 2 - py - ph / 2) / h, 4)],
            "size": [round(pw / h, 4), round(ph / h, 4)],
            "depth": depth,
            "uv": [round(v / SHEET, 5) for v in (sx, sy, sx + bw, sy + bh)],
        }
    sheet.save(OUT / f"{key}-cutouts.webp", quality=82, method=6, alpha_quality=85)
    if preview:
        ground = Image.new("RGBA", sheet.size, (60, 120, 90, 255))
        ground.alpha_composite(sheet)
        ground.convert("RGB").resize((1400, 1400), Image.LANCZOS).save(Path(preview) / f"{key}-sheet.png")
    px, py = world["portal"]
    print(key, "shrink", round(shrink, 2), [round((OUT / f"{key}-{n}.webp").stat().st_size / 1024) for n in ("print", "cutouts")], "KB")
    return {
        "width": round(w / h, 4),
        "portal": [round((px - w / 2) / h, 4), round((h / 2 - py) / h, 4)],
        "cutouts": cutouts,
        "drift": world["drift"],
    }


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    only_lift = "--lift" in sys.argv
    preview = next((arg for arg in sys.argv[1:] if arg != "--lift"), None)
    scenes = {key: build(key, world, preview, only_lift) for key, world in WORLDS.items()}
    if not only_lift:
        target = ROOT / "src/crew/world/scenes.json"
        target.write_text(json.dumps(scenes, indent=1) + "\n", encoding="utf-8", newline="\n")
