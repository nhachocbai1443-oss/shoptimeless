import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Đường dẫn /tool (không có #) cũng phải mở được trang quản lý Tool:
// web này dùng HashRouter nên route thật là /#/tool. Vercel đã rewrite
// mọi đường dẫn về index.html, ở đây chỉ cần đổi /tool thành /#/tool
// trước khi App mount, không cần tải lại trang.
if (
  typeof window !== 'undefined' &&
  (window.location.pathname === '/tool' || window.location.pathname.startsWith('/tool/')) &&
  !window.location.hash
) {
  window.location.hash = '#/tool';
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
