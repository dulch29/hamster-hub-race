from collections import deque
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
image = Image.open(root / "docs/ticket-reference.jpg").convert("RGBA")
width, height = image.size
pixels = image.load()
queue = deque([(column, 0) for column in range(width)] + [(column, height - 1) for column in range(width)] + [(0, row) for row in range(height)] + [(width - 1, row) for row in range(height)])
visited = set()
while queue:
    column, row = queue.popleft()
    if (column, row) in visited or not (0 <= column < width and 0 <= row < height):
        continue
    visited.add((column, row))
    red, green, blue, _ = pixels[column, row]
    brightness = max(red, green, blue)
    if brightness >= 100:
        continue
    alpha = max(0, (brightness - 8) / 92)
    pixels[column, row] = (
        min(255, round(red / alpha)) if alpha else 0,
        min(255, round(green / alpha)) if alpha else 0,
        min(255, round(blue / alpha)) if alpha else 0,
        round(alpha * 255),
    )
    queue.extend(((column - 1, row), (column + 1, row), (column, row - 1), (column, row + 1)))

image = image.crop(image.getbbox())
output = root / "public/sprites/tickets"
output.mkdir(parents=True, exist_ok=True)
for name, size in (("ticket_gold.png", 512), ("ticket_gold_sm.png", 96)):
    resized = image.resize((size, round(image.height * size / image.width)), Image.Resampling.LANCZOS)
    resized.save(output / name, optimize=True)
    print(name, resized.size)
