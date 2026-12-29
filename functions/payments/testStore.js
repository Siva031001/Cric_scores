// In-memory stand-in for the database.
const makeStore = (seed = {}) => {
  const data = JSON.parse(JSON.stringify(seed));
  const walk = (path, create) => {
    const parts = path.split('/').filter(Boolean); let n = data;
    for (let i = 0; i < parts.length - 1; i++) { if (typeof n[parts[i]] !== 'object' || n[parts[i]] === null) { if (!create) return [undefined, parts[parts.length - 1]]; n[parts[i]] = {}; } n = n[parts[i]]; }
    return [n, parts[parts.length - 1]];
  };
  const get = async (p) => { if (!p) return data; const [n, k] = walk(p, false); const v = n ? n[k] : undefined; return v === undefined ? null : JSON.parse(JSON.stringify(v)); };
  const set = async (p, v) => { const [n, k] = walk(p, true); n[k] = JSON.parse(JSON.stringify(v)); };
  return {
    data, get, set,
    update: async (p, o) => { const cur = (await get(p)) || {}; await set(p, { ...cur, ...o }); },
    // Behaves like the real Admin SDK: the callback is first run with null (nothing cached yet).
    // Returning undefined then aborts for good; otherwise it is run again with the stored value.
    transaction: async (p, fn) => {
      let nv = fn(null);
      if (nv === undefined) return { committed: false, value: null };
      const cur = await get(p);
      if (cur !== null) { nv = fn(cur); if (nv === undefined) return { committed: false, value: cur }; }
      await set(p, nv); return { committed: true, value: nv };
    },
  };
};

module.exports = { makeStore };
