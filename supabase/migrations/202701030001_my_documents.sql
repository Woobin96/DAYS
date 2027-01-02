-- Register the new text for optional read receipts only. No publication or agreement.
insert into public.legal_documents(kind,version,purpose) values
  ('privacy','0.4.1','notice'),
  ('terms','0.4.1','required');
