import { fileURLToPath } from 'node:url';
import { defineConfig } from "@playwright/test";
import base from "../../playwright.config";
export default defineConfig({...base,testDir:fileURLToPath(new URL("../../e2e",import.meta.url)),outputDir:"/tmp/hint-me-entrances-20260910/final-results",webServer:undefined,use:{...base.use,baseURL:"http://127.0.0.1:5205"},reporter:[["list"],["json",{outputFile:"/tmp/hint-me-entrances-20260910/final-e2e.json"}]]});
