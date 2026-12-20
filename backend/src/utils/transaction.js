import mongoose from 'mongoose';
mongoose.set('transactionAsyncLocalStorage', true);
// No standalone fallback: financial changes must commit together or roll back together.
export const atomic = fn => mongoose.connection.transactionAsyncLocalStorage?.getStore()?.session ? fn() : mongoose.connection.transaction(fn);
