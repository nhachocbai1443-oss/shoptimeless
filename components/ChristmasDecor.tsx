import React, { useEffect } from 'react';

// Trang trí Giáng Sinh: ông già Noel bay (code SVG do user gửi — đúng con
// ông già Noel của Melody: 1 tuần lộc kéo xe trượt tuyết đỏ chở quà, bay
// ngang dải trên trang, hướng bay ngẫu nhiên trái/phải, bay chậm êm như
// Melody (~32px/giây — thời gian bay tính theo quãng đường), nhấp nhô
// lên xuống rõ theo thời gian, rớt quà lấp lánh phía sau xe) + tuyết rơi khắp trang.
// Gắn ở App.tsx, ngoài Layout nên hiện trên mọi trang (trang chủ, shop
// phụ, chi tiết, checkout, admin).
// Khác bản gốc: logic bay chạy trong useEffect với dọn dẹp đầy đủ khi
// unmount (hủy requestAnimationFrame, xóa timer, gỡ container + tia quà
// còn sót), và không bay khi user bật prefers-reduced-motion.
// File santaSleighImage.ts (ảnh clip-art cũ) không còn dùng nữa.

const SANTA_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 180" width="100%" height="100%"><path d="M262 104 Q298 92 336 106" stroke="#8b5a2b" stroke-width="2.5" fill="none" stroke-linecap="round"></path><circle cx="298" cy="97" r="3" fill="#ffd54f" stroke="#c9a227" stroke-width="1"></circle><g transform="translate(328,46)"><circle cx="8" cy="62" r="6.5" fill="#fff"></circle><rect x="16" y="76" width="9" height="20" rx="4.5" fill="#a8703a"></rect><rect x="29" y="78" width="9" height="18" rx="4.5" fill="#be8445"></rect><rect x="50" y="78" width="9" height="18" rx="4.5" fill="#be8445"></rect><rect x="63" y="76" width="9" height="20" rx="4.5" fill="#a8703a"></rect><rect x="16" y="91" width="9" height="5" rx="2.5" fill="#5b3a1a"></rect><rect x="29" y="91" width="9" height="5" rx="2.5" fill="#5b3a1a"></rect><rect x="50" y="91" width="9" height="5" rx="2.5" fill="#5b3a1a"></rect><rect x="63" y="91" width="9" height="5" rx="2.5" fill="#5b3a1a"></rect><ellipse cx="40" cy="66" rx="32" ry="21" fill="#c88a4f"></ellipse><ellipse cx="42" cy="74" rx="19" ry="10" fill="#f6dfbd"></ellipse><path d="M60 18 Q55 2 62 -6 M57 8 Q49 6 47 -1 M62 -3 Q68 -5 70 -11" stroke="#7a4a1f" stroke-width="4" fill="none" stroke-linecap="round"></path><path d="M78 17 Q83 2 77 -6 M80 6 Q88 4 90 -3 M77 -3 Q72 -5 70 -9" stroke="#7a4a1f" stroke-width="4" fill="none" stroke-linecap="round"></path><ellipse cx="50" cy="26" rx="6.5" ry="10" fill="#c88a4f" transform="rotate(-32 50 26)"></ellipse><ellipse cx="50" cy="26" rx="3" ry="6" fill="#f4a9b8" transform="rotate(-32 50 26)"></ellipse><ellipse cx="92" cy="28" rx="6.5" ry="10" fill="#c88a4f" transform="rotate(32 92 28)"></ellipse><ellipse cx="92" cy="28" rx="3" ry="6" fill="#f4a9b8" transform="rotate(32 92 28)"></ellipse><circle cx="71" cy="42" r="25" fill="#c88a4f"></circle><ellipse cx="82" cy="53" rx="13" ry="10" fill="#f6dfbd"></ellipse><circle cx="62" cy="39" r="5" fill="#2b1a12"></circle><circle cx="64" cy="37" r="1.9" fill="#fff"></circle><circle cx="60.5" cy="41.5" r="1" fill="#fff"></circle><circle cx="80" cy="37" r="4.6" fill="#2b1a12"></circle><circle cx="81.8" cy="35" r="1.8" fill="#fff"></circle><circle cx="78.6" cy="39.4" r="0.9" fill="#fff"></circle><ellipse cx="55" cy="49" rx="4.5" ry="3" fill="#ff8fa3" opacity=".75"></ellipse><circle class="sv-glow" cx="90" cy="48" r="9" fill="#ff3b3b" opacity=".28"></circle><circle class="sv-nose" cx="90" cy="48" r="6" fill="#ff3b3b"></circle><circle cx="88.3" cy="46" r="1.8" fill="#fff" opacity=".85"></circle><path d="M78 58 Q83 62 88 58" stroke="#7a4a1f" stroke-width="1.8" fill="none" stroke-linecap="round"></path><path d="M52 62 Q68 74 88 64" stroke="#e53935" stroke-width="5.5" fill="none" stroke-linecap="round"></path><circle cx="70" cy="72" r="5" fill="#ffd54f" stroke="#c9a227" stroke-width="1.2"></circle><path d="M70 69 V75" stroke="#c9a227" stroke-width="1.2"></path></g><g transform="translate(40,70)"><rect x="20" y="14" width="28" height="28" rx="4" fill="#42a5f5"></rect><path d="M34 14 V42 M20 28 H48" stroke="#fff" stroke-width="4"></path><path d="M34 14 Q24 2 26 12 Z M34 14 Q44 2 42 12 Z" fill="#fff"></path><rect x="50" y="24" width="22" height="18" rx="3" fill="#66bb6a"></rect><path d="M61 24 V42 M50 33 H72" stroke="#ffeb3b" stroke-width="3"></path><circle cx="61" cy="22" r="3.4" fill="#ffeb3b"></circle><rect x="4" y="28" width="18" height="14" rx="3" fill="#ec6fa0"></rect><path d="M13 28 V42" stroke="#fff" stroke-width="3"></path></g><g transform="translate(150,22)"><path d="M12 94 Q6 62 40 60 Q74 62 68 94 Z" fill="#e53935"></path><rect x="10" y="78" width="60" height="8" fill="#2b2b2b"></rect><rect x="34" y="76" width="12" height="12" rx="2" fill="#ffd54f"></rect><rect x="38" y="80" width="4" height="4" fill="#2b2b2b"></rect><g class="sv-wave"><path d="M62 72 Q88 70 94 46" stroke="#e53935" stroke-width="11" fill="none" stroke-linecap="round"></path><circle cx="95" cy="43" r="6.5" fill="#fff"></circle></g><circle cx="40" cy="38" r="22" fill="#ffd9b8"></circle><path d="M18 40 Q15 74 40 76 Q65 74 62 40 Q52 52 40 50 Q28 52 18 40 Z" fill="#fff" stroke="#ece4e4" stroke-width="1"></path><path d="M27 39 Q31 34 35 39" stroke="#3a2a2a" stroke-width="2.4" fill="none" stroke-linecap="round"></path><path d="M45 39 Q49 34 53 39" stroke="#3a2a2a" stroke-width="2.4" fill="none" stroke-linecap="round"></path><ellipse cx="25" cy="45" rx="4.5" ry="3" fill="#ff8fa3" opacity=".8"></ellipse><ellipse cx="55" cy="45" rx="4.5" ry="3" fill="#ff8fa3" opacity=".8"></ellipse><circle cx="40" cy="44" r="4.2" fill="#f7a08a"></circle><path d="M40 47 Q28 44 25 52 Q34 56 40 50 Q46 56 55 52 Q52 44 40 47 Z" fill="#fff" stroke="#ece4e4" stroke-width="1"></path><ellipse cx="40" cy="58" rx="3.4" ry="2.8" fill="#c2453d"></ellipse><path d="M16 28 Q14 2 40 1 Q60 1 70 17 Q76 26 66 28 Z" fill="#e53935"></path><rect x="13" y="23" width="54" height="11" rx="5.5" fill="#fff" stroke="#ece4e4" stroke-width="1"></rect><circle cx="73" cy="22" r="7" fill="#fff" stroke="#ece4e4" stroke-width="1"></circle></g><g transform="translate(40,70)"><path d="M8 76 Q-8 76 -6 60" stroke="#c9a227" stroke-width="5" fill="none" stroke-linecap="round"></path><path d="M8 76 L226 76" stroke="#c9a227" stroke-width="5" stroke-linecap="round"></path><path d="M14 66 Q14 40 40 40 L196 40 Q218 42 222 62 Q221 72 208 72 L26 72 Q14 72 14 66 Z" fill="#d32f2f"></path><path d="M18 52 Q120 62 220 52" stroke="#ffd54f" stroke-width="4" fill="none" stroke-linecap="round"></path><path d="M120 68 C110 62 108 56 114 55 C117 55 119 57 120 59 C121 57 123 55 126 55 C132 56 130 62 120 68 Z" fill="#fff" opacity=".9"></path><rect x="52" y="72" width="4" height="8" fill="#c9a227"></rect><rect x="172" y="72" width="4" height="8" fill="#c9a227"></rect></g><path class="sv-tw" d="M20 30 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="#ffd54f"></path><path class="sv-tw sv-tw2" d="M246 20 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" fill="#fff59d"></path></svg>`;

const GIFT_PALETTES: Array<[string, string]> = [
  ['#66bb6a', '#ffeb3b'],
  ['#ffb300', '#d32f2f'],
  ['#42a5f5', '#ffffff'],
  ['#ec6fa0', '#ffffff'],
];

const SNOWFLAKES = [
  { left: '3%', size: 14, duration: 13, delay: 0, opacity: 0.8 },
  { left: '9%', size: 18, duration: 11, delay: 2, opacity: 0.6 },
  { left: '17%', size: 12, duration: 15, delay: 5, opacity: 0.7 },
  { left: '26%', size: 20, duration: 12, delay: 1, opacity: 0.5 },
  { left: '34%', size: 13, duration: 14, delay: 7, opacity: 0.8 },
  { left: '45%', size: 17, duration: 10, delay: 3, opacity: 0.6 },
  { left: '56%', size: 12, duration: 16, delay: 0, opacity: 0.7 },
  { left: '64%', size: 19, duration: 12, delay: 4, opacity: 0.5 },
  { left: '74%', size: 14, duration: 13, delay: 6, opacity: 0.8 },
  { left: '83%', size: 16, duration: 11, delay: 2, opacity: 0.6 },
  { left: '92%', size: 13, duration: 15, delay: 8, opacity: 0.7 },
  { left: '97%', size: 18, duration: 12, delay: 1, opacity: 0.5 },
];

const ChristmasDecor: React.FC = () => {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const container = document.createElement('div');
    container.className = 'santa-flight';
    container.setAttribute('aria-hidden', 'true');
    document.body.appendChild(container);

    let rafId = 0;
    const timeouts: number[] = [];
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timeouts.push(id);
      return id;
    };

    function spawn_spark(x: number, y: number) {
      const palette =
        GIFT_PALETTES[Math.floor(Math.random() * GIFT_PALETTES.length)];
      const size = 14 + Math.floor(Math.random() * 8);
      const dx = (Math.random() * 32 - 16).toFixed(2);
      const spark = document.createElement('span');
      spark.className = 'santa-spark';
      spark.style.setProperty('--sx', x + 'px');
      spark.style.setProperty('--sy', y + 'px');
      spark.style.setProperty('--dx', dx + 'px');
      spark.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' +
        size +
        '" height="' +
        size +
        '">' +
        '<rect x="3" y="10" width="18" height="12" rx="2" fill="' +
        palette[0] +
        '"></rect>' +
        '<rect x="2" y="7" width="20" height="5" rx="1.5" fill="' +
        palette[0] +
        '"></rect>' +
        '<path d="M12 7 V22" stroke="' +
        palette[1] +
        '" stroke-width="2.6"></path>' +
        '<path d="M12 7 Q6 0 5 5 Q5 8 12 7 Z M12 7 Q18 0 19 5 Q19 8 12 7 Z" fill="' +
        palette[1] +
        '"></path>' +
        '</svg>';
      document.body.appendChild(spark);
      later(() => spark.remove(), 1550);
    }

    function launch_flight() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const left_to_right = Math.random() > 0.5;
      const start_x = left_to_right ? -180 : vw + 20;
      const end_x = left_to_right ? vw + 20 : -180;
      const start_y = 60 + Math.random() * Math.max(80, vh * 0.25);
      const end_y = 60 + Math.random() * Math.max(120, vh * 0.35);
      // Bay chậm như Melody (~32px/giây, ~1 phút/băng ngang trên desktop):
      // thời gian bay tính theo quãng đường thay vì cố định 8,5-12s, vì
      // cố định thì màn hình rộng bay rất nhanh. Bay ngang mức, không
      // nghiêng theo độ dốc nữa (nghiêng + lượn sóng làm xe bị lắc).
      const duration =
        (Math.abs(end_x - start_x) / 32) * 1000 * (0.9 + Math.random() * 0.2);
      const flip = left_to_right ? '' : ' scaleX(-1)';

      container.innerHTML = SANTA_SVG;
      container.style.opacity = '0.92';

      let start_time = 0;
      let last_spark = 0;

      function tick(now: number) {
        if (!start_time) start_time = now;
        const elapsed = now - start_time;
        const progress = Math.min(1, elapsed / duration);
        const x = start_x + (end_x - start_x) * progress;
        // Bay lên bay xuống rõ như web Melody: lắc dọc theo thời gian
        // (±30px, ~3,5 giây/chu kỳ) — thấy rõ xe nhấp nhô trong lúc bay.
        // (Bản trước chỉ lắc ±8px nên nhìn như bay ngang một đường thẳng.)
        const wave_y = Math.sin(now * 0.0018) * 30;
        const y = start_y + (end_y - start_y) * progress + wave_y;

        container.style.transform =
          'translate(' +
          x.toFixed(2) +
          'px, ' +
          y.toFixed(2) +
          'px)' +
          flip;

        if (now - last_spark > 300 && progress > 0.03 && progress < 0.96) {
          last_spark = now;
          const tail_x = left_to_right ? x + 22 : x + 135;
          spawn_spark(tail_x, y + 40);
        }

        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          container.style.opacity = '0';
          later(() => {
            container.innerHTML = '';
            later(launch_flight, 4000 + Math.random() * 6000);
          }, 450);
        }
      }

      rafId = requestAnimationFrame(tick);
    }

    later(launch_flight, 800);

    return () => {
      cancelAnimationFrame(rafId);
      timeouts.forEach((id) => clearTimeout(id));
      container.remove();
      document.querySelectorAll('.santa-spark').forEach((el) => el.remove());
    };
  }, []);

  return (
    <>
      <style>{`
        .santa-flight{position:fixed;left:0;top:0;width:165px;height:67.5px;pointer-events:none;z-index:9999;will-change:transform,opacity;filter:drop-shadow(rgba(0,0,0,.18) 0 4px 5px);transition:opacity .45s;opacity:0}
        .santa-spark{position:fixed;left:0;top:0;pointer-events:none;line-height:0;z-index:9998;animation:santa-sp 1.5s ease-out forwards}
        .santa-spark svg{display:block}
        @keyframes santa-sp{from{opacity:.95;transform:translate(var(--sx),var(--sy)) scale(1)}to{opacity:0;transform:translate(calc(var(--sx) + var(--dx)),calc(var(--sy) + 50px)) scale(.3) rotate(160deg)}}
        .sv-wave{transform-box:fill-box;transform-origin:10% 90%;animation:sv-w 1.1s ease-in-out infinite}
        @keyframes sv-w{0%,100%{transform:rotate(-9deg)}50%{transform:rotate(9deg)}}
        .sv-glow{animation:sv-g 1.6s ease-in-out infinite}
        @keyframes sv-g{0%,100%{opacity:.15}50%{opacity:.5}}
        .sv-tw{transform-box:fill-box;transform-origin:center;animation:sv-t 1.8s ease-in-out infinite}
        .sv-tw2{animation-delay:.9s}
        @keyframes sv-t{0%,100%{opacity:.4;transform:scale(.6)}50%{opacity:1;transform:scale(1.1)}}
        @keyframes snow-fall {
          from { transform: translateY(-8vh); }
          to { transform: translateY(108vh); }
        }
        @media (prefers-reduced-motion: reduce) {
          .santa-flight, .santa-spark, .snow-flake { animation: none !important; }
        }
      `}</style>

      {/* Tuyết rơi khắp trang */}
      {SNOWFLAKES.map((f, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="snow-flake pointer-events-none fixed top-0 z-40 select-none text-white"
          style={{
            left: f.left,
            fontSize: f.size,
            opacity: f.opacity,
            animation: `snow-fall ${f.duration}s linear ${f.delay}s infinite`,
          }}
        >
          ❄
        </span>
      ))}
    </>
  );
};

export default ChristmasDecor;
