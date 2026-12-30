// This package's tests can't resolve `$app/forms`. They only render on the server, where attachments
// never run.
export const enhance = () => () => {};
