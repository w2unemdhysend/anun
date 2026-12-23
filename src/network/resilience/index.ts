/**
 * Everything a room needs to get over lost connections. Nothing in here touches the page, the network or a timer:
 * the game passes in clocks, storage and messages, and carries out what comes back.
 *
 *   sessionIdentity   who a tab is, and which seat belongs to whom
 *   heartbeatMonitor  how good each line is right now
 *   snapshotSync      one message that brings a returning player up to date
 *   sealedBackup      the full table in pieces that no guest can read alone
 *   hostMigration     who hosts next, and the way there
 */
export * from './heartbeatMonitor';
export * from './hostMigration';
export * from './sealedBackup';
export * from './sessionIdentity';
export * from './snapshotSync';
