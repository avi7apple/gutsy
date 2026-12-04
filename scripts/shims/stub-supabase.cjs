const fail = () => {
  throw new Error("Supabase is not available in this test");
};
module.exports = { supabase: { from: fail, auth: { getUser: fail } } };
