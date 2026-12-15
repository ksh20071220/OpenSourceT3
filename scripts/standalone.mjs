// [공통 파일] npm run standalone — 파일 하나를 열어 쓰는 로컬 버전
import { build } from 'vite'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const result = await build({
  envDir: false,
  define: { 'import.meta.env.VITE_SUPABASE_URL': '""', 'import.meta.env.VITE_SUPABASE_ANON_KEY': '""' },
  build: {
    write: false, assetsInlineLimit: 8_000_000, modulePreload: false, cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
    license: true, chunkSizeWarningLimit: 900,
  },
})
const outputs = (Array.isArray(result) ? result : [result]).flatMap((bundle) => bundle.output)
const js = outputs.filter((o) => o.type === 'chunk')
const asset = (suffix) => outputs.find((o) => o.fileName.endsWith(suffix))?.source
const css = asset('.css')
if (js.length !== 1 || !css || !String(css).includes('base64,')) throw Error('단일 JS와 글꼴이 포함된 CSS가 필요합니다.')
const logo = 'data:image/svg+xml;base64,' + readFileSync('public/favicon.svg').toString('base64')
const notices = [
  readFileSync('LICENSE','utf8'), asset('license.md') || '',
  readFileSync('node_modules/pretendard/dist/LICENSE.txt','utf8'),
  readFileSync('node_modules/lucide-react/LICENSE', 'utf8'),
].join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;')
const html = String(asset('index.html'))
  .replace('/favicon.svg', logo)
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () =>
    '<script type="module">' + js[0].code.replace(/<\/script/gi, '<\\/script') + '</script>')
  .replace('</body>', () => '<pre id="licenses" hidden>' + notices + '</pre></body>')
mkdirSync('standalone', {recursive:true})
writeFileSync('standalone/OpenSourceT3.html', html)
console.log('standalone/OpenSourceT3.html')
