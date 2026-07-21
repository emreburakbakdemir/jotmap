import { useState } from 'react';
import type { VisibleTypes, VisibleStatuses } from '../components/Sidebar';

export function useFilters() {
  const [search, setSearch] = useState('');
  const [visibleTypes, setVisibleTypes] = useState<VisibleTypes>({
    firewall: true,
    lb: true,
    backendService: true,
    instanceGroup: true,
    instance: true,
    healthCheck: true,
  });
  const [visibleStatuses, setVisibleStatuses] = useState<VisibleStatuses>({
    RUNNING: true,
    STOPPED: true,
    TERMINATED: true,
  });

  function resetFilters() {
    setSearch('');
    setVisibleTypes({
      firewall: true, lb: true, backendService: true, instanceGroup: true,
      instance: true, healthCheck: true,
    });
    setVisibleStatuses({ RUNNING: true, STOPPED: true, TERMINATED: true });
  }

  return {
    search, setSearch,
    visibleTypes, setVisibleTypes,
    visibleStatuses, setVisibleStatuses,
    resetFilters,
  };
}
