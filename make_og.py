"""Build the 1200x630 social preview card for SoloOps Calculators."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1200, 630
BG_TOP = (19, 29, 52)
BG_BOTTOM = (30, 45, 83)
ACCENT = (111, 131, 255)
WHITE = (255, 255, 255)
MUTED = (178, 190, 214)

BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"

img = Image.new("RGB", (W, H), BG_TOP)
draw = ImageDraw.Draw(img)

# vertical gradient
for y in range(H):
    t = y / (H - 1)
    r = int(BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * t)
    g = int(BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * t)
    b = int(BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * t)
    draw.line([(0, y), (W, y)], fill=(r, g, b))

# soft accent glow top-right
glow = Image.new("L", (W, H), 0)
gdraw = ImageDraw.Draw(glow)
for radius, alpha in ((470, 26), (330, 30), (210, 34)):
    gdraw.ellipse([W - 120 - radius, -radius + 40, W - 120 + radius, 40 + radius], fill=alpha)
glow = glow.filter(ImageFilter.GaussianBlur(90))
img = Image.composite(Image.new("RGB", (W, H), ACCENT), img, glow)

draw = ImageDraw.Draw(img)

# brand mark
mark = 64
draw.rounded_rectangle([80, 78, 80 + mark, 78 + mark], radius=18, fill=ACCENT)
f_mark = ImageFont.truetype(BOLD, 40)
tw = draw.textbbox((0, 0), "S", font=f_mark)[2]
draw.text((80 + (mark - tw) / 2, 78 + 10), "S", font=f_mark, fill=(11, 16, 32))

f_brand = ImageFont.truetype(BOLD, 30)
draw.text((164, 92), "SoloOps Calculators", font=f_brand, fill=WHITE)

# headline
f_title = ImageFont.truetype(BOLD, 76)
draw.text((78, 196), "Free calculators for", font=f_title, fill=WHITE)
draw.text((78, 284), "solo operators", font=f_title, fill=(160, 176, 255))

# tagline
f_sub = ImageFont.truetype(REG, 32)
draw.text((80, 392), "Gumroad profit  ·  Freelance rate  ·  AI ROI", font=f_sub, fill=MUTED)

# pills
f_pill = ImageFont.truetype(REG, 26)
x = 80
for label in ("No signup", "Runs in your browser", "Free"):
    box = draw.textbbox((0, 0), label, font=f_pill)
    w = box[2] - box[0]
    draw.rounded_rectangle([x, 470, x + w + 48, 470 + 52], radius=26, outline=(90, 108, 160), width=2)
    draw.text((x + 24, 482), label, font=f_pill, fill=(214, 223, 244))
    x += w + 48 + 16

# bottom rule + url
draw.line([(80, 566), (W - 80, 566)], fill=(58, 74, 116), width=2)
f_url = ImageFont.truetype(REG, 24)
draw.text((80, 582), "puleun58-collab.github.io/solo-ops-tools", font=f_url, fill=(150, 164, 196))

img.save("assets/og.png", optimize=True)
print("saved assets/og.png", img.size)
