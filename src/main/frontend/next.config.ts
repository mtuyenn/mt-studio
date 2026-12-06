import type {NextConfig} from 'next';
import path from 'node:path';
const config:NextConfig={devIndicators:false,allowedDevOrigins:['127.0.0.1'],images:{unoptimized:true},turbopack:{root:path.resolve('../../..'),rules:{'*.css':{loaders:['@tailwindcss/turbopack'],as:'*.css'}}}};
config.experimental={proxyTimeout:600000,proxyClientMaxBodySize:'128mb'};
// Only the web origin is used by browsers. These destinations stay server-side.
config.rewrites=async()=>['api','media','studio'].map(prefix=>({source:`/${prefix}/:path*`,destination:`${process.env.STUDIO_API_INTERNAL||'http://127.0.0.1:4000'}/${prefix}/:path*`}));
export default config;
