// Compatibility entrypoint for the SQLite-backed ADC application.
require('./api').app.listen(Number(process.env.PORT || 4173), () => {
  console.log('ADC server http://localhost:' + (process.env.PORT || 4173));
});
