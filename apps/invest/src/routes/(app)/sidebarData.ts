import ArrowLeftRightIcon from '@lucide/svelte/icons/arrow-left-right';
import BellIcon from '@lucide/svelte/icons/bell';
import ChartCandlestickIcon from '@lucide/svelte/icons/chart-candlestick';
import HouseIcon from '@lucide/svelte/icons/house';
import LandmarkIcon from '@lucide/svelte/icons/landmark';
import ShieldIcon from '@lucide/svelte/icons/shield';

import type { SidebarData } from '#lib/types.js';

export const sidebarData: SidebarData = {
	navMain: [
		{ title: 'Dashboard', url: '/dashboard', icon: HouseIcon },
		{ title: 'Transactions', url: '/transactions', icon: ArrowLeftRightIcon },
		{ title: 'Accounts', url: '/accounts', icon: LandmarkIcon },
		{ title: 'Securities', url: '/securities', icon: ChartCandlestickIcon },
		{ title: 'Alerts', url: '/alerts', icon: BellIcon }
	],
	navSetup: [{ title: 'Admin', url: '/admin', icon: ShieldIcon, adminOnly: true }]
};
