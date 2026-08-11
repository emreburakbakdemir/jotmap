import { useState } from 'react';

export interface InitxVisibleTypes {
  initxRule: boolean;
  initxSupervisor: boolean;
  pkgxConfig: boolean;
  initxInclude: boolean;
  initxMod: boolean;
}

export function useInitxFilters() {
  const [search, setSearch] = useState('');
  const [visibleTypes, setVisibleTypes] = useState<InitxVisibleTypes>({
    initxRule: true,
    initxSupervisor: true,
    pkgxConfig: true,
    initxInclude: true,
    initxMod: true,
  });

  // See useFilters: a newly loaded topology re-selects every type without
  // clearing the search term.
  function resetTypeFilters() {
    setVisibleTypes({
      initxRule: true, initxSupervisor: true, pkgxConfig: true,
      initxInclude: true, initxMod: true,
    });
  }

  function resetFilters() {
    setSearch('');
    resetTypeFilters();
  }

  return {
    search, setSearch,
    visibleTypes, setVisibleTypes,
    resetTypeFilters,
    resetFilters,
  };
}
