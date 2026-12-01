import React from 'react';
import { App as AntApp, ConfigProvider } from 'antd';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import { QueryClientProvider } from '@tanstack/react-query';

import { queryClient } from './lib/queryClient';
import { COLORS } from './theme/colors';
import App from './App';

import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
import './styles.css';
import './features/screening/workspace.css';

for (const [name, value] of Object.entries(COLORS)) {
  const tokenName = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  document.documentElement.style.setProperty(`--color-${tokenName}`, value);
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element not found.');

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ConfigProvider
          theme={{
            token: {
              colorPrimary: COLORS.primary,
              colorText: COLORS.text,
              colorTextSecondary: COLORS.textMuted,
              colorBorder: COLORS.inputBorder,
              borderRadius: 10,
              controlHeight: 38,
              fontFamily:
                "'DM Sans Variable', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
            },
          }}
        >
          <AntApp>
            <App />
          </AntApp>
        </ConfigProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);
