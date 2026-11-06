import {defineConfig,devices} from '@playwright/test';
const port=process.env.E2E_PORT??'8091';
export default defineConfig({testDir:'e2e',fullyParallel:false,workers:1,timeout:45000,use:{baseURL:`http://127.0.0.1:${port}`,channel:'chrome',trace:'retain-on-failure'},projects:[{name:'mobile',use:{...devices['Pixel 7'],defaultBrowserType:'chromium'}},{name:'desktop',use:{viewport:{width:1280,height:900}}}],webServer:{command:'npm run preview',env:{PORT:port},url:`http://127.0.0.1:${port}`,reuseExistingServer:false},reporter:'list'});
