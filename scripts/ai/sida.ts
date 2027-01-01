/**
 * The trial page of the AI work: where the key is pasted, and where the trials' results are shown.
 *
 *   npx tsx scripts/ai/sida.ts      http://127.0.0.1:8275
 *
 * In Swedish on a computer that is set to it, else in English.
 * Only this computer reaches it, and only the page itself may send to it (Host, Origin and a word made
 * anew at each start). Asking which models there are costs nothing, and shows that the key works.
 */

import { createServer, type IncomingMessage } from 'node:http'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../lib/paths.ts'
import '../lib/net.ts'
import { tryKey } from '../../server/ai/client.ts'
import { guessLanguage, setLanguage } from '../../src/language.ts'
import { hasKey, readKey, removeKey, saveKey } from './nyckel.ts'

const spoken = guessLanguage([Intl.DateTimeFormat().resolvedOptions().locale])
setLanguage(spoken)
const own = (swedish: string, english: string): string => (spoken === 'sv' ? swedish : english)

const PORT = 8275
const HOST = `127.0.0.1:${PORT}`
const WORD = randomBytes(24).toString('hex')
export const RESULTS = join(ROOT, 'data', '.cache', 'ai', 'resultat.html')

/** Asked for its models, which costs nothing. */
async function answerOn(key: string): Promise<{ ok: boolean; text: string }> {
  try {
    await tryKey(key)
    return { ok: true, text: own('Nyckeln fungerar.', 'The key works.') }
  } catch (error) {
    return { ok: false, text: (error as Error).message }
  }
}

const page = () => `<!doctype html><html lang="${own('sv', 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${own('AI-provsida', 'AI trial page')}</title><style>
:root{color-scheme:light dark;--bg:#FBF6E9;--ink:#20302a;--card:#fff;--line:#d9d2bf;--accent:#1f5a43}
@media(prefers-color-scheme:dark){:root{--bg:#18201c;--ink:#ece7d8;--card:#222c27;--line:#3a463f;--accent:#7fc3a3}}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:48px 24px}h1{font-size:30px;margin:0 0 8px}
section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:22px;margin:24px 0}
label{display:block;font-weight:600;margin-bottom:6px}
input{width:100%;box-sizing:border-box;padding:12px;font:inherit;border:1px solid var(--line);border-radius:9px;background:var(--bg);color:inherit}
button{font:inherit;font-weight:600;padding:10px 18px;border-radius:9px;border:1px solid var(--accent);background:var(--accent);color:var(--card);cursor:pointer;margin:14px 8px 0 0}
button.quiet{background:none;color:var(--accent)}button:disabled{opacity:.5}
#svar{min-height:1.5em;margin:14px 0 0;font-weight:600}a{color:var(--accent)}
</style></head><body><main><h1>${own('AI-provsida', 'AI trial page')}</h1>
<section><form id="f" autocomplete="off"><label for="k">${own('Din nyckel till AI-tjänsten', 'Your key to the AI service')}</label>
<input id="k" type="password" autocomplete="off" spellcheck="false" placeholder="${hasKey() ? own('En nyckel är sparad. Klistra in en ny för att byta.', 'A key is saved. Paste a new one to replace it.') : own('Klistra in nyckeln här', 'Paste the key here')}">
<button>${own('Testa och spara', 'Try it and save')}</button>${hasKey() ? `<button type="button" class="quiet" id="bort">${own('Ta bort nyckeln', 'Remove the key')}</button>` : ''}
<p id="svar" role="status">${hasKey() ? own('En nyckel är sparad.', 'A key is saved.') : ''}</p></form>
<p>${own('Nyckeln testas mot AI-tjänsten, utan kostnad, och sparas sedan krypterad av Windows för ditt konto på den här datorn. Den skickas bara till tjänsten den hör till.', 'The key is tried at the AI service, at no cost, and then saved encrypted by Windows for your account on this computer. It is only sent to the service it belongs to.')}</p></section>
${existsSync(RESULTS) ? '<p><a href="/resultat">Se resultaten från testerna</a></p>' : ''}
</main><script>
const say=t=>document.getElementById('svar').textContent=t
const send=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:{'x-ord':'${WORD}'},body});return r.ok?r.json():{ok:false,text:'${own('Sidan är gammal. Ladda om den och försök igen.', 'The page is old. Load it again and try once more.')}'}}
document.getElementById('f').onsubmit=async e=>{e.preventDefault();const k=document.getElementById('k');if(!k.value.trim())return say('${own('Klistra in nyckeln först.', 'Paste the key first.')}')
const b=e.target.querySelector('button');b.disabled=true;say('${own('Testar …', 'Trying …')}');const a=await send('/nyckel',k.value.trim()).catch(()=>({text:'${own('Provsidan svarar inte.', 'The page does not answer.')}'}));if(a.ok)k.value='';say(a.text);b.disabled=false}
const bort=document.getElementById('bort');if(bort)bort.onclick=async()=>{await send('/bort','');location.reload()}
</script></body></html>`

async function read(req: IncomingMessage): Promise<string> {
  let text = ''
  for await (const part of req) {
    text += part
    if (text.length > 2000) throw new Error('för långt')
  }
  return text.trim()
}

const server = createServer(async (req, res) => {
  const send = (status: number, type: string, body: string) => {
    res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' })
    res.end(body)
  }
  try {
    if (req.headers.host !== HOST) return send(403, 'text/plain', 'nej')
    if (req.method === 'GET' && req.url === '/') return send(200, 'text/html', page())
    if (req.method === 'GET' && req.url === '/resultat' && existsSync(RESULTS)) return send(200, 'text/html', readFileSync(RESULTS, 'utf8'))
    if (req.method !== 'POST') return send(404, 'text/plain', 'finns inte')
    if (req.headers.origin !== `http://${HOST}` || req.headers['x-ord'] !== WORD) return send(403, 'text/plain', 'nej')
    if (req.url === '/bort') {
      removeKey()
      return send(200, 'application/json', '{"ok":true}')
    }
    if (req.url !== '/nyckel') return send(404, 'text/plain', 'finns inte')
    const key = await read(req)
    if (!/^[\x21-\x7e]{20,400}$/.test(key)) return send(200, 'application/json', JSON.stringify({ ok: false, text: own('Det där ser inte ut som en nyckel. Kopiera hela, utan mellanslag.', 'That does not look like a key. Copy all of it, without spaces.') }))
    const answer = await answerOn(key)
    if (answer.ok) {
      saveKey(key)
      if (readKey() !== key) throw new Error('Nyckeln gick inte att läsa tillbaka.')
      answer.text += own(' Den är sparad.', ' It is saved.')
      console.log('nyckel sparad')
    }
    send(200, 'application/json', JSON.stringify(answer))
  } catch (error) {
    send(200, 'application/json', JSON.stringify({ ok: false, text: (error as Error).message }))
  }
})
server.listen(PORT, '127.0.0.1', () => console.log(`Provsidan: http://${HOST}`))
