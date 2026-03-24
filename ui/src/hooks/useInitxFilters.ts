import { useState } from 'react';

export interface InitxVisibleTypes {
  initxHostRule: boolean;
  initxSupervisor: boolean;
  initxAppConfig: boolean;
  initxInclude: boolean;
  initxMod: boolean;
}

export function useInitxFilters() {
  const [search, setSearch] = useState('');
  const [visibleTypes, setVisibleTypes] = useState<InitxVisibleTypes>({
    initxHostRule: true,
    initxSupervisor: true,
    initxAppConfig: true,
    initxInclude: true,
    initxMod: true,
  });

  function resetFilters() {
    setSearch('');
    setVisibleTypes({
      initxHostRule: true, initxSupervisor: true, initxAppConfig: true,
      initxInclude: true, initxMod: true,
    });
  }

  return {
    search, setSearch,
    visibleTypes, setVisibleTypes,
    resetFilters,
  };
}
