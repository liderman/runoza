const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// Only a route, never window handles, screen contents or a replayable action.
function screenTicket(config, { id, run }) {
  if (!uuid.test(id) || !uuid.test(run) || !config.deviceId || !config.server)
    throw Error("COMPUTER_ACCESS_DENIED");
  return {
    server: config.server,
    device: config.deviceId,
    id,
    run,
    expires: Date.now() + 30 * 60_000,
  };
}
function pendingScreen(config) {
  const item = config.screenResume;
  if (
    config.token &&
    item &&
    item.server === config.server &&
    item.device === config.deviceId &&
    uuid.test(item.id) &&
    uuid.test(item.run) &&
    item.expires > Date.now()
  )
    return item;
}
module.exports = { screenTicket, pendingScreen };
