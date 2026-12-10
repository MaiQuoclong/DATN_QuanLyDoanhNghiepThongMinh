import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import RanhGioiLoi from './components/RanhGioiLoi';
import { NhaCungCapXacThuc } from './context/NguCanhXacThuc';
import './styles/bienMau.css';
import './styles/trangNghiepVu.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RanhGioiLoi>
      <BrowserRouter>
        <NhaCungCapXacThuc>
          <App />
        </NhaCungCapXacThuc>
      </BrowserRouter>
    </RanhGioiLoi>
  </StrictMode>,
);
