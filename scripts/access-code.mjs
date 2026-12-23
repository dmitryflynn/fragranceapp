// Prints a new access code and the matching KOLONE_ACCOUNTS entry.
import {newCode,hashCode} from '../vercel/session.mjs'
const name=process.argv[2]
if(!/^[a-z0-9_-]{1,40}$/.test(name||''))throw Error('Usage: node scripts/access-code.mjs name')
const code=newCode()
console.log('Access code (give this to '+name+', it is not stored):',code)
console.log('Entry for KOLONE_ACCOUNTS:',name+':'+hashCode(name,code))
