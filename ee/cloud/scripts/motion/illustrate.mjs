export function illustrate(id) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 432;
  const c = canvas.getContext('2d');
  const ink = '#182439',
    paper = '#f7f6ef',
    lime = '#c9fa72',
    blue = '#657bda',
    red = '#ff816e',
    sky = '#a2c6ff';
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const tau = 2 * Math.PI;
  function rect(x, y, w, h, color, r = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function text(s, x = 384, y = 216, size = 60, color = paper, font = 'bold Arial') {
    c.font = `${font.split(' ')[0]} ${size}px ${font.slice(font.indexOf(' ') + 1)}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(s, x, y);
  }
  function dot(x, y, r, color = lime) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = color;
    c.fill();
  }
  function line(points, p = 1, color = lime, width = 5) {
    c.beginPath();
    c.moveTo(...points[0]);
    let length = 0;
    points.slice(1).forEach(([x, y], i) => {
      length += Math.hypot(x - points[i][0], y - points[i][1]);
      c.lineTo(x, y);
    });
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash([length * clamp(p), length + 1]);
    c.stroke();
    c.setLineDash([]);
  }
  const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  function layer(x, y, scale, draw, angle = 0, alpha = 1) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    c.globalAlpha = clamp(alpha);
    draw();
    c.restore();
  }
  function screen(x, y, w, h, n = 0) {
    rect(x - w / 2, y - h / 2, w, h, paper, 14);
    const left = x - w * 0.4;
    dot(left, y - h * 0.36, 5, red);
    rect(left, y - h * 0.23, w * 0.8, h * 0.36, [blue, '#218064', '#b44439'][n], 7);
    times(3, (i) => rect(left, y + h * (0.21 + i * 0.075), w * (0.8 - i * 0.16), 5, ink, 2));
  }
  function pointer(x, y, k = 1) {
    layer(x, y, k, () => {
      c.fillStyle = lime;
      c.beginPath();
      for (const point of [
        [0, 0],
        [12, 44],
        [19, 30],
        [36, 28],
      ])
        c.lineTo(...point);
      c.fill();
    });
  }
  function backdrop() {
    rect(0, 0, 768, 432, blue);
    dot(510, 140, 80, lime);
    dot(175, 520, 335, ink);
    dot(655, 585, 370, '#248668');
  }
  window.draw = (t) => {
    c.reset();
    rect(0, 0, 768, 432, ink);
    const p = smooth((t - 0.16) / 0.65),
      q = smooth((t - 0.31) / 0.36),
      hit = Math.sin(q * Math.PI),
      spring = 1 - Math.exp(-9 * t) * Math.cos(16 * t),
      index = Math.min(2, Math.floor(t * 3));
    const words = ['Find', 'your', 'rhythm'];
    const scene = (b, x = 0) => {
      rect(x, 0, 768, 432, b ? lime : blue);
      text(b ? 'Two' : 'One', 384 + x, 216, 100, b ? ink : paper);
    };
    const pulse = (s, k) => layer(384, 216, k, () => text(s, 0, 0, 92));
    switch (id) {
      case 'caption-highlight':
      case 'caption-clip-wipe':
      case 'mk-callout-highlight':
        words.forEach((s, i) => {
          const x = [176, 345, 551][i],
            w = i === 2 ? 234 : 155;
          c.save();
          if (id === 'caption-clip-wipe') {
            c.beginPath();
            c.rect(x - w / 2, 165, w * clamp(t * 4 - i), 100);
            c.clip();
          } else if (index === i)
            rect(
              x - w / 2,
              172,
              w * (id === 'caption-highlight' ? clamp((t * 3 - i) * 5) : 1),
              88,
              id === 'caption-highlight' ? red : lime,
              12,
            );
          text(s, x, 216, 56, i === index && id !== 'caption-clip-wipe' ? ink : paper);
          c.restore();
        });
        break;
      case 'caption-kinetic-slam':
        layer(384 + (index % 2 ? -1 : 1) * 700 * (1 - smooth((t * 3 - index) * 4)), 216, 1, () =>
          text(words[index], 0, 0, 142, lime),
        );
        break;
      case 'caption-editorial-emphasis':
        text('Find your', 384, 150, 44);
        layer(384, 256, 1, () => text('rhythm', 0, 0, 132, lime, 'italic Georgia'), 0, p);
        break;
      case 'caption-weight-shift':
        times(2, (i) =>
          text(
            ['Find your', 'rhythm'][i],
            384,
            165 + i * 100,
            86,
            `rgba(247,246,239,${i ? 0.35 + 0.65 * q : 1 - 0.65 * q})`,
            q > 0.5 === !!i ? 'bold Arial' : 'normal Arial',
          ),
        );
        break;
      case 'whip-pan-cut':
        c.filter = `blur(${hit * 14}px)`;
        scene(false, -768 * q);
        scene(true, 768 * (1 - q));
        break;
      case 'match-cut':
      case 'cut-the-curve': {
        const swap = t > 0.5;
        rect(0, 0, 768, 432, swap ? blue : ink);
        const x = 90 + 588 * p;
        if (swap && id === 'cut-the-curve') rect(x - 50, 166, 100, 100, lime, 10);
        else dot(x, 216, 50, swap ? paper : lime);
        break;
      }
      case 'text-match-cut':
        text(t < 0.5 ? 'Build' : 'Launch', 384, 116 + 200 * p, 120, t < 0.5 ? paper : lime);
        break;
      case 'type-match-cut':
        text('Open', 384, 216 - 300 * p, 90);
        text('Open', 384, 216 + 300 * p, 90);
        rect(0, 216 - 216 * p, 768, 432 * p, lime);
        if (p > 0.35) text('Inside', 384, 216, 84, ink);
        break;
      case 'zoom-through-transition':
      case 'parallax-zoom':
      case 'screen-flow-carousel':
        times(3, (i) => {
          const rail = id === 'screen-flow-carousel';
          const x = 384 + (i - (rail ? 2 * p : 1)) * (320 + (!rail && id === 'parallax-zoom' ? 280 * p : 0));
          if (i === 1 || id !== 'zoom-through-transition')
            layer(x, 216, rail ? 1 - 0.22 * Math.min(1, Math.abs(i - 2 * p)) : i === 1 ? 1 + 2.2 * p : 1, () =>
              screen(0, 0, 280, 178, i),
            );
        });
        break;
      case 'iris-reveal':
        scene(false);
        c.beginPath();
        c.arc(295, 210, p * 540, 0, tau);
        c.clip();
        scene(true);
        break;
      case 'directional-wipe':
        scene(false);
        scene(true, 768 * (1 - p));
        break;
      case 'fade-through':
        c.globalAlpha = Math.abs(2 * p - 1);
        scene(p > 0.5);
        break;
      case 'kinetic-type-swap':
        text('Make it', 240);
        text(['clear', 'fast', 'yours'][index], 514, 216 + 40 * (1 - smooth((t * 3 - index) * 5)), 60, lime);
        break;
      case 'headline-slam':
        pulse('Impact', 1 + 3 * (1 - smooth(t * 3)) + 0.09 * Math.sin(t * 35) * Math.exp(-5 * t));
        break;
      case 'marker-highlight':
      case 'inline-highlight':
      case 'vox-annotate':
        if (id === 'marker-highlight')
          line(
            [
              [340, 235],
              [565, 218],
            ],
            p,
            lime,
            61,
          );
        else rect(340, 180, 224 * p, 74, id === 'vox-annotate' ? '#ffcd76' : lime);
        text('Stay', 252);
        text('curious', 451, 216);
        c.save();
        c.beginPath();
        c.rect(340, 170, 225 * p, 100);
        c.clip();
        text('curious', 451, 216, 60, ink);
        c.restore();
        if (id === 'vox-annotate')
          line(
            [
              [350, 266],
              [550, 266],
            ],
            q,
            red,
          );
        break;
      case 'strikethrough-replace':
        text('Later', 282);
        line(
          [
            [193, 216],
            [370, 216],
          ],
          smooth(t * 3),
          red,
          8,
        );
        layer(495, 216 + 50 * (1 - q), 1, () => text('Now', 0, 0, 60, lime), 0, q);
        break;
      case 'variable-axis-type':
        layer(384, 216, 1, () => {
          c.scale(0.48 + 0.52 * p, 1);
          text('Stretch', 0, 0, 140);
        });
        break;
      case 'ticker-takeover':
      case 'split-flap-board': {
        const flap = id === 'split-flap-board';
        c.beginPath();
        c.rect(100, 166, 568, 100);
        c.clip();
        if (flap)
          times(5, (i) => {
            const x = 192 + 96 * i;
            rect(x - 44, 166, 88, 100, blue, 7);
            const k = clamp(t * 2 - i * 0.16);
            text(k === 1 ? 'READY'[i] : String.fromCharCode(65 + Math.floor(k * 21)), x, 216, 72);
            rect(x - 44, 215, 88, 3, ink);
          });
        else
          ['Draft', 'Review', 'Ready'].forEach((w, i) =>
            text(w, 384, 216 + 100 * (i - 2 * p), 72, lime, 'bold monospace'),
          );
        break;
      }
      case 'code-diff':
      case 'code-highlight':
      case 'code-scroll':
      case 'code-morph':
      case 'code-typing':
      case 'code-terminal-run':
      case 'terminal-simulator':
      case 'code-snippet-dark-modern':
      case 'code-snippet-apple-terminal-pro': {
        const terminal = id.includes('terminal'),
          apple = id.includes('apple'),
          modern = id.includes('modern');
        rect(64, 55, 640, 322, apple ? '#000' : '#0b1120', 18);
        [red, '#ffcb74', lime].forEach((color, i) => dot(94 + i * 23, 85, 7, color));
        if (modern) {
          rect(74, 114, 64, 244, ink);
          text('JS', 106, 147, 21, sky);
        }
        const mono = (s, x, y, color = paper) => text(s, x, y, 27, color, 'normal monospace');
        if (id === 'code-diff') {
          layer(384, 180, 1 - smooth(t * 2), () => mono('− const size = 8', 0, 0, red));
          layer(384, 242 - 62 * q, q, () => mono('+ const size = 16', 0, 0, lime));
          mono('  render(size)', 384, 263);
        } else if (id === 'code-morph') {
          mono('return', 217, 216, sky);
          mono('first', 344 + 176 * p, 216 - 66 * hit);
          mono('+', 432, 216, lime);
          mono('last', 520 - 176 * p, 216 + 66 * hit);
        } else if (['code-highlight', 'code-scroll'].includes(id)) {
          c.beginPath();
          c.rect(74, 108, 620, 253);
          c.clip();
          const target = id === 'code-scroll' ? 6 : 2;
          times(9, (i) => {
            const y = 132 + i * 48 - (target - 2) * 48 * p;
            if (i === target) rect(111, y - 21, 546 * p, 42, blue, 6);
            mono(`frame(${i + 1}, timeline)`, 384, y, i === target ? paper : sky);
          });
        } else {
          const s = terminal ? '$ render cut.mp4' : 'const cut = timeline.play()';
          const part = s.slice(0, Math.ceil(s.length * clamp(t * (terminal ? 2.2 : 1.35))));
          mono(part + (t < 0.8 ? '▏' : ''), 384, 173, apple ? paper : sky);
          if (terminal && t > 0.49) mono(id === 'terminal-simulator' ? 'Building frames…' : 'Encoding…', 384, 236);
          if (terminal && t > 0.74) mono('✓ Export complete', 384, 296, lime);
        }
        break;
      }
      case 'code-particle-assemble':
        text('play()', 384, 216, 112, lime, 'bold monospace');
        {
          const pixels = c.getImageData(0, 0, 768, 432).data;
          rect(0, 0, 768, 432, ink);
          for (let y = 150; y < 282; y += 3)
            for (let x = 130; x < 638; x += 3)
              if (pixels[(y * 768 + x) * 4] > 100)
                dot(x + Math.sin(x * y) * (1 - p) * 410, y + Math.cos(x + y * y) * (1 - p) * 260, 1.6);
        }
        break;
      case 'cursor-zoom-follow':
      case 'oversized-cursor':
      case 'browser-device-stage':
      case 'cursor-annotate': {
        const zoom = id === 'cursor-zoom-follow' ? p : 0;
        layer(
          384 - 126 * zoom,
          216 + 63 * zoom + (id === 'browser-device-stage' ? 110 * (1 - spring) : 0),
          1 + zoom,
          () => screen(0, 0, 500, 310),
        );
        if (id === 'browser-device-stage') break;
        if (id === 'cursor-annotate') {
          const path = times(85, (i) => [384 + 233 * Math.cos(i * 0.08), 171 + 73 * Math.sin(i * 0.08)]);
          line(path, p, lime);
          pointer(...path[Math.floor(84 * p)]);
        } else
          pointer(
            150 + 360 * p - 126 * zoom,
            350 - 197 * p + 63 * zoom,
            id === 'oversized-cursor' ? 3.5 - 0.55 * hit : 1,
          );
        break;
      }
      case 'streaming-text':
        ['Your first cut is ready.', 'I trimmed the pauses.'].forEach((s, i) =>
          text(s.slice(0, Math.max(0, Math.floor(t * 12 - i * 5) * 5)), 384, 180 + i * 68, 44),
        );
        break;
      case 'native-notification-pop':
        backdrop();
        layer(384, 90 - 180 * (1 - spring), 1, () => {
          rect(-262, -55, 524, 110, paper, 26);
          dot(-201, 0, 32, blue);
          text('Your export is ready', 30, 0, 32, ink);
        });
        break;
      case 'comparison-split':
        rect(768 - 384 * p, 0, 384 * p, 432, lime);
        text('Before', 384 - 192 * p);
        text('After', 960 - 384 * p, 216, 60, ink);
        break;
      case 'exploded-stack':
        times(3, (i) =>
          layer(336, 216 + (1 - i) * (15 + 104 * p), 1, () => {
            c.transform(1, 0.26, -1, 0.26, 0, 0);
            rect(-116, -116, 232, 232, [blue, sky, lime][i], 12);
          }),
        );
        break;
      case 'constellation-hub':
      case 'radial-surround':
        times(6, (i) => {
          const x = 384 + 265 * Math.cos((i * tau) / 6),
            y = 216 + 150 * Math.sin((i * tau) / 6),
            k = smooth(t * 3 - i * 0.32);
          if (id === 'constellation-hub')
            line(
              [
                [384, 216],
                [x, y],
              ],
              k,
              sky,
              3,
            );
          layer(x, y, k, () => {
            rect(-64, -26, 128, 52, blue, 26);
            text(['Share', 'Export', 'Sync', 'Film', 'Edit', 'Mix'][i], 0, 0, 25);
          });
        });
        dot(384, 216, 65);
        text('Studio', 384, 216, 32, ink);
        break;
      case 'flowchart':
      case 'tracing-beam':
      case 'hw-pipeline':
      case 'state-chip-rail':
      case 'grid-card-assemble': {
        const tree = id === 'flowchart',
          grid = id === 'grid-card-assemble',
          hand = id === 'hw-pipeline';
        const nodes = tree
          ? [
              [384, 85],
              [202, 300],
              [566, 300],
            ]
          : grid
            ? times(6, (i) => [158 + (i % 3) * 226, 136 + Math.floor(i / 3) * 160])
            : [
                [154, 216],
                [384, 216],
                [614, 216],
              ];
        nodes.forEach(([x, y], i) => {
          const k = smooth(t * 4 - i * 0.44);
          if (i && !grid) {
            const [a, b] = nodes[tree ? 0 : i - 1];
            line(
              hand
                ? times(36, (j) => [a + ((x - a) * j) / 35, b + 25 * Math.sin(j / 11) + 2 * Math.cos(j)])
                : [
                    [a, b],
                    [a, (b + y) / 2],
                    [x, (b + y) / 2],
                    [x, y],
                  ],
              k,
              sky,
              4,
            );
          }
        });
        nodes.forEach(([x, y], i) =>
          layer(
            x,
            y,
            id === 'state-chip-rail' || id === 'tracing-beam' ? 1 : smooth(t * 4 - i * 0.44),
            () => {
              const active = id === 'state-chip-rail' ? index === i : p * 2 >= i;
              rect(-88, grid ? -65 : -38, 176, grid ? 130 : 76, active ? lime : paper, tree ? 2 : 18);
              if (grid)
                line(
                  [
                    [-16, -24],
                    [0, -38],
                    [16, -24],
                  ],
                  smooth(t * 4 - i * 0.44),
                  blue,
                );
              text(
                (tree
                  ? ['Ready?', 'Edit', 'Publish']
                  : ['Draft', 'Review', 'Publish', 'Share', 'Track', 'Archive'])[i],
                0,
                grid ? 20 : 0,
                28,
                ink,
                hand ? 'italic Georgia' : 'bold Arial',
              );
            },
            hand ? Math.sin(i + 3) * 0.07 : 0,
          ),
        );
        if (id === 'tracing-beam') {
          c.shadowBlur = 22;
          c.shadowColor = red;
          dot(154 + 460 * p, 254, 12, red);
        }
        break;
      }
      case 'number-wheel':
        c.beginPath();
        c.rect(0, 141, 768, 150);
        c.clip();
        times(3, (i) => {
          const roll = p * [4, 6, 9][i];
          times(10, (j) => text(j, 286 + i * 98, 216 + 150 * (j - roll), 132, lime, 'bold monospace'));
        });
        break;
      case 'chart-story':
      case 'data-chart':
      case 'mk-line-graph': {
        const points = times(6, (i) => [113 + i * 108, [300, 233, 260, 134, 168, 85][i]]);
        line(
          [
            [69, 356],
            [700, 356],
          ],
          1,
          sky,
          2,
        );
        points.forEach(([x, y], i) => {
          const h = (356 - y) * smooth(t * 2.5 - i * 0.25);
          if (id !== 'mk-line-graph') rect(x - 34, 356 - h, 68, h, blue, 5);
          if (p >= i / 5 && id !== 'chart-story') dot(x, y, 7);
          if (t > 0.84 && i === 5) text('271', x, y - 32, 32);
        });
        if (id !== 'chart-story') line(points, p);
        break;
      }
      case 'bar-chart-race':
      case 'week-in-merges':
        times(3, (i) => {
          const x = 155 + [405 - 310 * p, 245 + 246 * p, 102 + 54 * p][i],
            y = 113 + 103 * (id === 'week-in-merges' ? i : [q, 1 - q, 2][i]);
          text(['Ada', 'Jay', 'Kim'][i], 92, y, 26);
          if (id === 'week-in-merges') {
            line(
              [
                [154, y],
                [665, y],
              ],
              1,
              sky,
              2,
            );
            dot(155 + (x - 155) * p, y - 20 * Math.abs(Math.sin(t * 14)), 26, [lime, sky, red][i]);
          } else rect(155, y - 29, x - 155, 58, [lime, sky, red][i], 6);
        });
        break;
      case 'mk-progress-stat':
        text(`${Math.round(87 * p)}%`, 384, 185, 120);
        rect(145, 285, 478, 8, blue);
        rect(145, 285, 416 * p, 8, lime);
        break;
      case 'world-map':
      case 'nyc-paris-flight': {
        const land = [
          '  XXXXXXX   XX   XXXXXXXXXXXXXXX',
          ' XXXXXXXXX      XXXXXXXXXXXXXXXX',
          '   XXXXXX      XXXXXXXXXXXXXXXXX',
          '    XXXX       XXXXXXX XXX  XX',
          '      XX       XXXXXX   X   X',
          '       XXXXX     XXXX       XX',
          '        XXX      XXX       XXXX',
          '        XX        X       XXXXXX',
          '        X                     X',
        ];
        land.forEach((row, j) =>
          [...row].forEach((ch, i) => {
            if (ch === 'X') dot(53 + i * 21, 110 + j * 25, 9, id === 'world-map' && i < 32 * p ? lime : blue);
          }),
        );
        if (id === 'nyc-paris-flight') {
          const path = times(101, (i) => [202 + 1.87 * i, 160 - 90 * Math.sin((i * Math.PI) / 100)]);
          line(path, p);
          text('NYC', 202, 194, 22);
          text('Paris', 389, 194, 22);
          text('✈', ...path[Math.floor(100 * p)], 42);
        }
        break;
      }
      case 'yt-feather-highlight':
        screen(384, 216, 565, 342);
        {
          const g = c.createRadialGradient(204 + 350 * p, 185, 50, 204 + 350 * p, 185, 158);
          g.addColorStop(0, '#0000');
          g.addColorStop(1, '#000b');
          rect(0, 0, 768, 432, g);
        }
        break;
      case 'hw-callout-circle':
      case 'hw-arrow':
      case 'hw-underline':
        text('Look here', 384, 216, 68);
        if (id === 'hw-arrow') {
          line(
            times(61, (i) => [75 + i * 5, 130 - i + 2 * Math.sin(i) + i * i * 0.019]),
            p,
          );
          line(
            [
              [345, 108],
              [375, 138],
              [334, 143],
            ],
            smooth((t - 0.8) * 8),
          );
        } else
          line(
            times(111, (i) =>
              id === 'hw-underline'
                ? [216 + 3 * i, 264 + 3 * Math.sin(i * 0.42)]
                : [384 + (201 + 3 * Math.sin(i)) * Math.cos(0.06 * i), 216 + 76 * Math.sin(0.06 * i)],
            ),
            p,
          );
        break;
      case 'lt-clean-bar':
      case 'lt-accent-underline':
      case 'lt-mask-reveal':
      case 'lt-kicker-name': {
        backdrop();
        const bar = id === 'lt-clean-bar',
          kicker = id === 'lt-kicker-name';
        c.beginPath();
        c.rect(55, 227, 356 * p, 163);
        c.clip();
        if (bar) {
          rect(55, 250, 350, 137, paper);
          rect(55, 250, 9, 137, lime);
        }
        text('Mira Lane', 224, 306 + 42 * (1 - p), 47, bar ? ink : paper);
        text('DIRECTOR', 167, kicker ? 255 : 356, 20, bar ? ink : lime);
        if (id === 'lt-accent-underline') rect(106, 333, 246 * q, 4, lime);
        if (id === 'lt-mask-reveal') rect(400 * p, 255, 12, 123, lime);
        break;
      }
      case 'pull-back-reveal':
        layer(384, 216, 3.8 - 2.8 * p, () => {
          rect(-280, -155, 560, 310, blue, 18);
          text('Monthly plays', 0, -106, 28);
          text('8,024', 0, 0, 68);
          line([
            [-220, 122],
            [-82, 83],
            [40, 113],
            [220, 66],
          ]);
        });
        break;
      case 'pan-stations':
        times(3, (i) =>
          layer(384 + (i - p * 2) * 496, 216, 1, () => {
            screen(0, -24, 452, 246, i);
            text(['Capture', 'Edit', 'Publish'][i], 0, 135, 32);
          }),
        );
        break;
      case 'focus-rack':
        times(2, (i) => {
          c.filter = `blur(${12 * (i ? 1 - p : p)}px)`;
          screen(249 + 275 * i, 162 + 112 * i, 332 + 68 * i, 202 + 36 * i, i);
        });
        break;
      case 'device-frame-stage':
      case 'multi-device-splay':
      case 'macos-tahoe-liquid-glass':
      case 'vfx-iphone-device':
      case 'ui-3d-reveal':
      case 'carousel-vision-1': {
        const laptop = id.startsWith('macos'),
          fan = id === 'multi-device-splay',
          ring = id === 'carousel-vision-1',
          ui = id === 'ui-3d-reveal';
        if (laptop) backdrop();
        times(fan || ring ? 3 : 1, (i) => {
          const phone = !(laptop || ui || ring || (fan && i !== 2));
          const w = phone ? 162 : fan && i === 1 ? 238 : ring ? 204 : 436,
            h = phone ? 326 : ring ? 238 : 265;
          layer(
            384 + (fan ? (i - 1) * 205 * p : ring ? Math.sin((i / 3 + p * 0.23) * tau) * 280 : 0),
            216 + (fan || ring ? 0 : 80 * (1 - p)),
            ring ? 1 + 0.13 * Math.cos((i / 3 + p * 0.23) * tau) : 0.84 + 0.16 * p,
            () => {
              if (!fan && !ring) c.transform(0.33 + 0.67 * p, 0.21 * (1 - p), 0, 1, 0, 0);
              rect(-w / 2 - 9, -h / 2 - 9, w + 18, h + 18, '#090e18', 21);
              screen(0, 0, w, h, i);
              if (phone) rect(-23, -h / 2 + 6, 46, 9, ink, 6);
              if (laptop) {
                rect(-264, 141, 528, 14, paper, 7);
                rect(-178, 84, 356, 42, '#9cc9fa99', 16);
                times(7, (j) => dot(-144 + 48 * j, 105, 14, j % 2 ? blue : red));
              }
            },
            fan ? (i - 1) * p * 0.17 : ring ? 0.11 : id === 'vfx-iphone-device' ? -0.34 + 0.54 * p : 0,
          );
        });
        break;
      }
      case 'cta-close':
      case 'cta-lockup':
      case 'logo-brand-close':
      case 'logo-sting':
      case 'titlecard-lockup':
      case 'testimonial-card': {
        if (id === 'logo-sting') {
          pulse('Orbit', 0.2 + 0.8 * spring);
          c.globalAlpha = 1 - p;
          line(
            times(121, (i) => [
              384 + 305 * p * Math.cos((i * tau) / 120),
              216 + 305 * p * Math.sin((i * tau) / 120),
            ]),
            1,
            lime,
            7,
          );
        } else if (id === 'logo-brand-close' || id === 'cta-close') {
          const logo = id === 'logo-brand-close';
          [...(logo ? 'Orbit' : ['Start', 'today'])].forEach((s, i) => {
            const k = smooth(t * 3 - 0.32 * i);
            layer(
              384 + (i - (logo ? 2 : 0.5)) * (logo ? 81 : 255),
              216 + 90 * (1 - k),
              1,
              () => text(s, 0, 0, logo ? 110 : 86),
              0,
              k,
            );
          });
        } else {
          const quote = id === 'testimonial-card',
            cta = id === 'cta-lockup';
          layer(
            384,
            184 + 28 * (1 - p),
            1,
            () => text(quote ? '“A faster first cut.”' : cta ? 'Try Orbit' : 'In motion', 0, 0, 64),
            0,
            p,
          );
          layer(384, 274, cta ? spring * q : q, () => {
            if (cta) rect(-116, -29, 232, 58, lime, 29);
            if (quote) dot(-112, 0, 23, blue);
            text(quote ? 'Mira Lane' : cta ? 'Get started' : 'CHAPTER 01', 0, 0, 27, cta ? ink : lime);
          });
        }
        break;
      }
      case 'dynamic-grid':
      case 'halftone-field':
      case 'fractal-noise':
      case 'grain-overlay':
      case 'vignette':
      case 'filmed-screen': {
        if (id === 'dynamic-grid') {
          const gap = 30 + 20 * p;
          times(29, (i) => {
            rect(i * gap, 0, 2, 432, blue);
            rect(0, i * gap, 768, 2, blue);
          });
        } else if (id === 'halftone-field')
          times(48, (i) =>
            times(27, (j) => dot(8 + i * 16, 8 + j * 16, 4 + 3.9 * Math.sin(i * 0.21 + j * 0.17 - t * tau), sky)),
          );
        else if (id === 'fractal-noise') {
          c.filter = 'blur(30px)';
          times(90, (i) =>
            dot(
              384 + 455 * Math.sin(i * 42 + t * 0.5),
              216 + 300 * Math.cos(i * 25 + t),
              45 + (i % 36),
              i % 2 ? '#ffffff45' : '#00000066',
            ),
          );
        } else if (id === 'filmed-screen') {
          c.transform(0.96, 0.1 * (1 - p), -0.1, 1, 40, 0);
          c.filter = `blur(${4 * (1 - p)}px)`;
          screen(384, 216, 605, 357);
          c.filter = 'none';
          times(86, (i) => rect(0, i * 5, 768, 1, '#0003'));
        } else {
          backdrop();
          if (id === 'grain-overlay') {
            let seed = 1 + Math.floor(t * 72);
            times(22000, () => {
              seed = (seed * 16807) % 2147483647;
              rect(seed % 768, Math.floor(seed / 768) % 432, 2, 2, seed % 2 ? '#fff5' : '#0005');
            });
          } else {
            const g = c.createRadialGradient(384, 216, 60, 384, 216, 430);
            g.addColorStop(0, '#0000');
            g.addColorStop(1, `rgba(0,0,0,${p})`);
            rect(0, 0, 768, 432, g);
          }
        }
        break;
      }
      case 'confetti':
        times(146, (i) =>
          layer(
            384 + Math.sin(i * 41) * t * 605,
            342 - (550 + (i % 33) * 19) * t + 820 * t * t,
            1,
            () => rect(-5, -10, 10, 20, [lime, red, sky][i % 3]),
            i * t * 3,
          ),
        );
        break;
      case 'spring-pop':
      case 'beat-accent':
        if (id === 'beat-accent') rect(0, 0, 768, 432, `rgba(255,255,255,${hit ** 20})`);
        pulse(
          id === 'spring-pop' ? 'New' : 'Beat',
          id === 'spring-pop' ? 0.28 + 0.72 * spring : 1 + 0.18 * hit ** 8,
        );
        break;
      case 'outline-draw':
        text('Selected');
        line(
          times(129, (i) => {
            const a = (i * tau) / 128;
            const x = Math.cos(a),
              y = Math.sin(a);
            return [384 + 193 * Math.sign(x) * Math.abs(x) ** 0.25, 216 + 78 * Math.sign(y) * Math.abs(y) ** 0.25];
          }),
          p,
        );
        break;
      case 'success-check':
        dot(384, 216, 115 * spring);
        line(
          [
            [327, 215],
            [369, 257],
            [447, 174],
          ],
          q,
          ink,
          16,
        );
        break;
      case 'svg-stroke-trace':
        line(
          times(301, (i) => [384 + 256 * Math.sin((i * tau) / 300), 216 + 117 * Math.sin((i * tau) / 150)]),
          p,
          lime,
          10,
        );
        break;
      case 'motion-blur':
        times(18, (i) => {
          c.globalAlpha = (i + 1) / 100;
          dot(100 + 568 * smooth((t - 0.25 - (17 - i) * 0.005) / 0.43), 216, 63);
        });
        break;
      default:
        throw Error(`Missing illustration: ${id}`);
    }
    return canvas.toDataURL('image/jpeg', 0.95);
  };
}
