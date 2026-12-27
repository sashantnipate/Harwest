// Mirror the left half, except for the raised foot. Spaces are transparent.
const left = [
  "               ooo",
  "     y       oyyyy",
  "   y y y   oywhhyy",
  "    yyy   oyyyyyoo",
  "     poy oyyoppppp",
  "     yppgoyppyyppg",
  "      oypoppgwwppg",
  "  y     pyppwrwrpg",
  "  y  y  gppwrwwwpg",
  "y yyyo  oypwwwppog",
  " yyyy   pyopppoyyy",
  "  hoopyppygyyyyopp",
  "    poypoyyyoppppp",
  "      oypoppppyyyy",
  "         ppyyyhhhy",
  "         oyyyooppp",
  "          yppppppp",
  "         opppyyyyy",
  "        oyyooyyhhy",
  "       opppypooppp",
  "      oyyyo  pppyy",
  "      yhyo    oyyy",
  "       pp       oo",
  "       yyo",
  "       ppo",
  "       yyo",
  "       yo",
  "       o",
];
const rightFoot = ["       yyo", "      opp", "      yy", "      o", "", ""];
const width = 36;
const mascot = left.map((half, i) => {
  const right = rightFoot[i - (left.length - rightFoot.length)] ?? half;
  return (
    half.padEnd(width / 2) + [...right.padEnd(width / 2)].reverse().join("")
  );
});

// HARWEST uses the same pixel grid and gold highlights as the mascot.
const wordmark = [
  "h  h  hh  hhh  h   h hhhh  hhh hhhhh",
  "y  y y  y y  y y   y y    y      y",
  "y  y y  y y  y y   y y    y      y",
  "yyyy yyyy yyy  y y y yyy   yy    y",
  "y  y y  y y y  y y y y       y   y",
  "y  y y  y y  y y y y y       y   y",
  "o  o o  o o  o  o o  oooo ooo    o",
];
const rows = [...mascot, "", ...wordmark];

const palette: Record<string, string> = {
  y: "255;196;36",
  h: "255;230;105",
  o: "228;128;24",
  g: "173;76;23",
  p: "114;37;109",
  w: "255;249;231",
  r: "184;38;49",
};

// Half of the SVG's dome, goggles and striped shell. Each side has two arms.
const shell = [
  "   oyy",
  "  ywhh",
  " oyopp",
  " yppwg",
  "ypwrwg",
  "ypwwwg",
  "oypppy",
  " yyyop",
  "  pppy",
  "  oyhh",
  "  oppp",
  "   yyy",
];

export const agentWidth = 22;
export function agentSprite(color = true, frame = 0) {
  const pixels = Array.from({ length: 16 }, () =>
    Array<string>(agentWidth).fill(" "),
  );
  for (const side of [0, 1]) {
    const phase = (frame + side * 2) % 4;
    const bounce = frame % 2;
    function draw(x: number, y: number, rows: string[]) {
      rows.forEach((row, dy) => {
        for (const [dx, ink] of [...row].entries()) {
          if (ink !== " ")
            pixels[y + dy]![side ? agentWidth - 1 - x - dx : x + dx] = ink;
        }
      });
    }
    const swing = [0, 1, 2, 1][phase]!;
    draw(2, swing, ["y y y", " yyy", "  po", "   yp", "    po"]);
    draw(0, 6 - swing, ["y y y", " yyy", "  hppoy", "     pp"]);
    draw(5, bounce, shell);
    const legs = [
      ["  oyy", " yh", "  po", "   y"],
      ["   oy", "   yp", "   yy", "  yo"],
      ["  pyy", " oy", "yo", ""],
      ["   py", "  oy", "   po", ""],
    ];
    draw(4, 12, legs[phase]!);
  }
  return renderPixels(
    pixels.map((row) => row.join("")),
    agentWidth,
    color,
  );
}

export function harwestSprite(columns = 80, color = true) {
  const name = "HARWEST";
  const title = `\x1b[1;38;2;255;196;36m${name}\x1b[0m`;
  if (columns < width) return color ? title : name;
  return renderPixels(rows, width, color);
}

function renderPixels(rows: string[], width: number, color: boolean) {
  const lines = [];
  for (let y = 0; y < rows.length; y += 2) {
    let line = "";
    let previous = "";
    for (let x = 0; x < width; x++) {
      const top = palette[rows[y]![x]!];
      const bottom = palette[rows[y + 1]![x]!];
      if (!color) {
        const pixel = rows[y]![x];
        const shade =
          pixel === "p" ? "░" : pixel === "o" || pixel === "g" ? "▒" : "█";
        line += top && bottom ? shade : top ? "▀" : bottom ? "▄" : " ";
        continue;
      }
      const ink = top ?? bottom;
      const style = ink
        ? `38;2;${ink};${top && bottom ? "48;2;" + bottom : "49"}`
        : "0";
      if (style !== previous) line += `\x1b[${style}m`;
      previous = style;
      line += top ? "▀" : bottom ? "▄" : " ";
    }
    lines.push(line.trimEnd() + (color ? "\x1b[0m" : ""));
  }
  return lines.join("\n");
}
