globalThis.fetch = async () => { throw new Error("Network is disabled in unit tests. Mock fetch explicitly."); };
