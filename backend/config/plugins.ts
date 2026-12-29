import { r2UploadConfig } from '../src/utils/r2-upload';

export default () => {
  const upload = r2UploadConfig(process.env);
  return upload ? { upload: { config: upload } } : {};
};
