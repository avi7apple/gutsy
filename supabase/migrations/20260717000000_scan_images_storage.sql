-- Create the scan-images storage bucket for photo-mode scan uploads.
-- This bucket is public (images are served via public URLs in recent scans / history).

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'scan-images',
  'scan-images',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Authenticated users may upload only into their own user-id subfolder.
CREATE POLICY "Users can upload scan images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'scan-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Public read access (bucket is public, so URLs work without auth tokens).
CREATE POLICY "Public can view scan images"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'scan-images');

-- Users may only delete their own images.
CREATE POLICY "Users can delete own scan images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'scan-images'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
