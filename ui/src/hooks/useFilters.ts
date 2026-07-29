import { useState } from 'react';
import type { VisibleTypes } from '../components/Sidebar';
import type { VisibleStatuses } from '../utils/instanceStatus';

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
  // Only statuses the user has explicitly switched off are recorded; every
  // other status, known or not, stays visible by omission.
  const [visibleStatuses, setVisibleStatuses] = useState<VisibleStatuses>({});
  const [unconnectedGridColumns, setUnconnectedGridColumns] = useState<number | 'auto'>('auto');

  function resetFilters() {
    setSearch('');
    setVisibleTypes({
      firewall: true, lb: true, backendService: true, instanceGroup: true,
      instance: true, healthCheck: true,
    });
    setVisibleStatuses({});
    setUnconnectedGridColumns('auto');
  }

  return {
    search, setSearch,
    visibleTypes, setVisibleTypes,
    visibleStatuses, setVisibleStatuses,
    unconnectedGridColumns, setUnconnectedGridColumns,
    resetFilters,
  };
}
