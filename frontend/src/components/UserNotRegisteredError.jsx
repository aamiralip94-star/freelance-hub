import React from 'react';
export default function UserNotRegisteredError() {
  return <main className="min-h-screen flex flex-col items-center justify-center gap-4"><h1 className="text-2xl font-bold">Account not registered</h1><p>Please register to continue.</p><a className="text-emerald-600 underline" href="/register">Create an account</a></main>;
}
