import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import App from './App';
import { AuthProvider } from './state/auth';
import { CartProvider } from './state/cart';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider><CartProvider><App /></CartProvider></AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
