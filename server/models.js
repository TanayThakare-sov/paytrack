import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['owner', 'staff'], default: 'staff' }
}));

export const Customer = model('Customer', new Schema({
  name: { type: String, required: true },
  email: String,
  phone: String
}, { timestamps: true }));

export const Invoice = model('Invoice', new Schema({
  customer: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
  amount: { type: Number, required: true, min: 1 },
  dueDate: { type: Date, required: true },
  payments: [{ amount: Number, date: { type: Date, default: Date.now } }],
  lastReminded: Date
}, { timestamps: true, optimisticConcurrency: true }));
