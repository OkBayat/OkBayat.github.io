"""Render Open Graph cards for the built Jekyll site using the published titles."""
import json
import re
import sys
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit, unquote

from lxml import html
from PIL import Image, ImageDraw, ImageFont, features

FONTS = Path("/usr/share/fonts/truetype/dejavu")
INK = "#181735"
VIOLET = "#6241DB"
SIZE = (1200, 630)


@lru_cache(maxsize=100)
def font(size, bold=True):
    return ImageFont.truetype(str(FONTS / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")), size)


def layout(title, direction, width, height):
    for size in range(74, 21, -2):
        face = font(size)
        lines = []
        for word in title.replace("Pull Request", "Pull Request").split(" "):
            if lines and face.getlength(lines[-1] + " " + word, direction=direction) < width:
                lines[-1] += " " + word
            else:
                lines.append(word)
        if len(lines) * 1.5 * size <= height and all(
            face.getlength(line, direction=direction) < width for line in lines
        ):
            return lines, face
    raise ValueError(f"Card title does not fit: {title}")


def card(title, path, rtl):
    home = path == "/"
    project = path.startswith("/work/projects/")
    accent = "#09695D" if project else VIOLET
    canvas = Image.new("RGB", SIZE, "#F7F6FF" if not project else "#F0FAF7")
    draw = ImageDraw.Draw(canvas)
    draw.rectangle((0, 0, 15, 630), fill=accent)
    for x, y in [(82, 65), (105, 65), (82, 88)]:
        draw.ellipse((x, y, x + 16, y + 16), fill=accent)
    draw.text((144, 85), "OKBAYAT" if home else "MOHAMMAD BAYAT", anchor="lm", fill=INK, font=font(26))
    label = {
        "writing": "WRITING", "work": "WORK", "research-practice": "RESEARCH",
        "about": "ABOUT", "contact": "CONTACT",
    }.get(path.strip("/").split("/")[0], "PROFILE")
    if project:
        label = "PROJECTS"
    draw.text((1120, 85), label, anchor="rm", fill=accent, font=font(23))
    draw.line((82, 136, 1120, 136), fill="#C9C8D9", width=2)
    if home:
        draw.text((80, 272), "Mohammad Bayat", font=font(65), anchor="lm", fill=INK)
        draw.text((84, 366), "Founder, Software Engineer", font=font(34, False), anchor="lm", fill=accent)
        draw.text((84, 414), "and Leadership Facilitator", font=font(34, False), anchor="lm", fill=accent)
        with Image.open("assets/images/Mohammad-Bayat-Avatar.jpg") as portrait:
            canvas.paste(portrait.resize((328, 328), Image.Resampling.LANCZOS), (792, 167))
    else:
        subtitles = {
            "/work/projects/vocora": "English learning and IELTS preparation",
            "/work/projects/photora": "AI-assisted product photography",
            "/work/projects/k2quant": "Software for quantitative markets",
            "/work/projects/k2-os": "Business operations and decision-making",
            "/work/projects/familylink": "A decade of family support",
            "/work/leadership-learning/human-transformation/field-projects/learning-circle": "Learning and autonomy in childhood",
        }
        subtitle = subtitles.get(path)
        if subtitle:
            draw.text((84, 394), subtitle, font=font(36, False), anchor="lm", fill=accent)
        direction = "rtl" if rtl else "ltr"
        lines, face = layout(title, direction, 1035, 350)
        for i, line in enumerate(lines):
            y = (290 if subtitle else 328) + (i - (len(lines) - 1) / 2) * face.size * 1.5
            draw.text((1118 if rtl else 82, y), line, font=face, fill=INK,
                      anchor="rm" if rtl else "lm", direction=direction)
    draw.line((82, 520, 1120, 520), fill="#C9C8D9", width=2)
    draw.text((82, 566), "okbayat.com", font=font(28), fill=accent, anchor="lm")
    for i in range(6):
        draw.rectangle((978+i*25, 572-i*4, 994+i*25, 586), fill=accent)
    return canvas


def build(root):
    if not features.check("raqm"):
        raise RuntimeError("Pillow needs libraqm for Persian shaping")
    index = json.loads((root / "assets/js/search-data.json").read_text())
    count = 0
    for doc in index["docs"]:
        path = doc["url"]
        target = root / path.lstrip("/")
        page = Path(str(target) + ".html") if Path(str(target) + ".html").is_file() else target / "index.html"
        tree = html.fromstring(page.read_text(encoding="utf-8"))
        urls = tree.xpath('//meta[@property="og:image"]/@content')
        if len(urls) != 1:
            raise ValueError(f"Expected one OG image for {path}: {urls}")
        image = urlsplit(urls[0])
        if not image.path.startswith("/assets/share/"):
            continue  # author-supplied override
        output = root / unquote(image.path).lstrip("/")
        output.resolve().relative_to(root.resolve())
        output.parent.mkdir(parents=True, exist_ok=True)
        title = tree.xpath('//meta[@property="og:title"]/@content')[0]
        rtl = bool(re.search("[آ-ی]", title))
        card(title, path, rtl).save(output)
        count += 1
    print(f"Generated {count} bilingual social cards")


if __name__ == "__main__":
    build(Path(sys.argv[1] if len(sys.argv) > 1 else "_site"))
