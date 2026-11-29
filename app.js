const cookieParser = require('cookie-parser');
const express = require('express');
const httpErrors = require('http-errors');
const logger = require('morgan');
const path = require('path');

const indexRouter = require('./routes/index.js');
const druk3d = require('./routes/druk3d.js');
const filamenty = require('./routes/filamenty.js');
const koloNaukowe = require('./routes/kolonaukowe.js');
const osiagniecia = require('./routes/osiagniecia.js');
const producenci = require('./routes/producenci.js');

const app = express();

app.set('views', path.join(__dirname, 'views'));
// view engine setup
app.set('view engine', 'pug');

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

app.use(express.static(path.join(__dirname, 'public')));

app.use('/', indexRouter);
app.use('/druk3d', druk3d);
app.use('/filamenty', filamenty);
app.use('/kolonaukowe', koloNaukowe);
app.use('/osiagniecia', osiagniecia);
app.use('/producenci', producenci);

// catch 404 and forward to error handler
app.use((req, res, next) => {
  next(httpErrors(404));
});

// error handler
app.use((err, req, res, next) => {
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};

  // render the error page
  res.status(err.status || 500);
  res.render('error');
});

module.exports = app;
