// Storage boundary (PLAN §3.3). The rest of the app imports only this file;
// only src/store/ knows about IndexedDB. A server store can later implement the
// same API, and tests/unit/store.contract.js holds the behaviour tests for any backend.

/**
 * @typedef {{width:number, height:number, show:*, customShows:Array}} Stage
 * @typedef {{id:string, schema:number, title:string, createdAt:number, updatedAt:number,
 *            rev:number, stage:Stage, slideIds:string[], bytes:number}} Deck
 * @typedef {{id:string, schema:number, deckId:string, source:'pptx',
 *            origin:{fileName:string, importId:string, originalIndex:number},
 *            html:string, cssId:string, player:*, width:number, height:number,
 *            notes:string, title:string, mediaIds:string[], thumbnail:null}} Slide
 * @typedef {{id:string, schema:number, css:string}} Stylesheet
 * @typedef {{id:string, mime:string, bytes:Blob|ArrayBuffer|ArrayBufferView}} MediaInput
 * @typedef {{fileName:string, title?:string, stage:{width:number,height:number,show?:*,customShows?:Array},
 *            css:string, slides:Array<{html:string, notes?:string, title?:string, player?:*,
 *            width?:number, height?:number, mediaIds?:string[], originalIndex?:number}>,
 *            media?:MediaInput[]}} ImportResult
 * @typedef {{decks:Array<{id:string,title:string,bytes:number}>, total:number,
 *            estimate:{usage?:number, quota?:number}|null}} Usage
 *
 * @typedef {Object} Store
 * @property {(importResult:ImportResult)=>Promise<Deck>} saveImport  Always creates a new deck (owner Q5). Atomic.
 * @property {()=>Promise<Deck[]>} listDecks  Newest first (by updatedAt).
 * @property {(id:string)=>Promise<{deck:Deck, slides:Slide[], stylesheets:Stylesheet[]}|null>} getDeck  Slides in presentation order; null if missing.
 * @property {(ids:string[])=>Promise<Map<string,Blob>>} getMedia  Unknown ids are left out of the map.
 * @property {(id:string, title:string)=>Promise<Deck>} renameDeck  Throws StoreError('NOT_FOUND') for a missing deck.
 * @property {(id:string)=>Promise<boolean>} deleteDeck  Sweep GC in one transaction; false if the deck did not exist.
 * @property {()=>Promise<Usage>} usage
 * @property {()=>void} close
 */

export { StoreError } from './schema.js';
export { newId } from './ids.js';

/**
 * Open the default (IndexedDB) store.
 * @param {{name?:string, beforeWrite?:(storeName:string)=>void}} [options]
 *   `beforeWrite` (fault injection) is for tests only.
 * @returns {Promise<Store>}
 */
export async function openStore(options = {}) {
  const { openIdbStore } = await import('./idb.js');
  return openIdbStore(options);
}
