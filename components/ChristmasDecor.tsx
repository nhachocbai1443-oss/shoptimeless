import React from 'react';
import { SANTA_SLEIGH_SRC } from './santaSleighImage';

// Trang trí Giáng Sinh kiểu Melody: xe trượt tuyết của ông già Noel
// (tuần lộc kéo, chở quà) bay ngang từ phải sang trái ở dải phía trên
// trang, lặp liên tục, kèm tuyết rơi khắp trang.
// Ảnh gốc hướng sang phải (tuần lộc đi trước ở phía phải) nên lật
// ngang bằng -scale-x-100 để tuần lộc dẫn đầu phía trái khi bay sang trái.
// Hiện trên mọi trang (trang chủ, shop phụ, chi tiết, checkout, admin)
// vì gắn ở App.tsx, ngoài Layout.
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

const ChristmasDecor: React.FC = () => (
  <>
    <style>{`
      @keyframes santa-fly {
        from { transform: translateX(105vw); }
        to { transform: translateX(-280px); }
      }
      @keyframes santa-bob {
        0%, 100% { transform: translateY(-6px); }
        50% { transform: translateY(10px); }
      }
      @keyframes snow-fall {
        from { transform: translateY(-8vh); }
        to { transform: translateY(108vh); }
      }
      .santa-fly { animation: santa-fly 60s linear infinite; }
      .santa-bob { animation: santa-bob 2.2s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) {
        .santa-fly, .santa-bob, .snow-flake { animation: none !important; }
      }
    `}</style>

    {/* Ông già Noel bay từ phải sang trái, lặp liên tục */}
    <div
      className="santa-fly pointer-events-none fixed left-0 top-[104px] z-40"
      aria-hidden="true"
    >
      <div className="santa-bob">
        <img
          src={SANTA_SLEIGH_SRC}
          alt=""
          className="w-[130px] -scale-x-100 select-none sm:w-[180px]"
          draggable={false}
        />
      </div>
    </div>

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

export default ChristmasDecor;
