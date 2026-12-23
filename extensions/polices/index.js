// L'extension « Polices libres » : lire une police chez jsDelivr (paquet npm @fontsource, sous-ensemble latin, version exacte) et la refuser si son empreinte SHA-384 n'est pas celle d'ici. Mêmes fichiers,
// même version et mêmes empreintes que l'extension « Polices » de Publipostage+. Chargé par js/ui/fonts.js, dans la suite seulement ; rien n'est écrit dans le document que le nom de la police.
import { FREE } from '../../js/core/fonts.js';

export const VERSION = '5.3.0';
export const BASE = 'https://cdn.jsdelivr.net/npm/@fontsource/';
const FILES = { n: '400-normal', b: '700-normal', i: '400-italic', j: '700-italic' };
export const HASHES = Object.freeze({
  'open-sans': { n: 'sha384-Seg7/LzgpdM/9ZAberrvcA8iQqq5ZgSpmfhgs2iRZCbsFRgg5JwHE8b0jNIhJDgJ', b: 'sha384-DMqA8FRM/oEi1IC/u//ZFMoaipA9h9WbStdAIlPA+dMfiNWiyBnq/3SFHCkQ1HdB', i: 'sha384-kOQfvpa218xyZM+GU0UAv4vSPI/RkSvKBeC6gXNtso7OXv+owim6N0vV8aT4Gyq2', j: 'sha384-uSbc8t+ZU2DWmR+LVyphGT/oryrWZk8f8uAw2Cm1Vg0pKcrZ9L6I6ig0AcqtBdeU' },
  'lato': { n: 'sha384-7BOoYLdFPmbOL4g3lGqHSZJzpGwlZoyJk9rTHFa6UX6Qbc00uWEMb15XxvH9zby8', b: 'sha384-F6QzC87aIMe5eLzez8cs7yMvOKd2wnYZ6h3+SD4L77QzdphkPeXUb4iWC8eWMKNV', i: 'sha384-BqDSZigD083Jm4MvLAGf7FRMt6XDCDHVd+3HrUqAokJdpIOMgFqEfVZqwstO4tUc', j: 'sha384-uUjkZYVMlqtDWNDsrlSZcPkKq024BMovHjkTgAOYpcjurrGGDtSZIlw2L/JL64zP' },
  'nunito': { n: 'sha384-8rB/gUrnZpPzcre36MU4wWT/rA5r8vP59ZMl3y9rFy8U/UtQdrwXZcV+1G0IByny', b: 'sha384-bZ6jOaVIg0L2lWMLMU+uWVe+PvgL45n3xWxtfZ++HVRETypXnkx57xddmWh9q/Zq', i: 'sha384-ASB11lChSq7nkV3P/Ws+tZZ+0U0zaCleTaK1XTu1zg54lyRW0BSrA1gscYD5BFIH', j: 'sha384-WrNO1xZEJmW9AkJbFmbG+sVQruBZ4e4/ZmZLWIv4ke2diE6Qy1WkROskuGjSgqNE' },
  'dm-sans': { n: 'sha384-CTaAgRqcvJU5DuRzGrgA7COeKTN30/Cdzew5w0LUGagNsD3BcgcQSMTy+qwrIp6w', b: 'sha384-n/RuAdPc/DhCx7rObAAgtFBmHOYzZGZhvROfA3lbz7BmmNicN8l0ejyUdw2JTPxp', i: 'sha384-ylpiQ9i8D77ahLSiWalYJdXaOh9QKZT8zJrdhO+E6ufVaH6Ef74FC8V07eK0SEYY', j: 'sha384-rJqhTEr87EYX3vkghmWzdns1O5G7Stwd7VQfUIk9lu6Zg0JCiiUmq8lGWu8CEwql' },
  'inter': { n: 'sha384-e3arOTSNBLDvHrmcDrNvE4ecZDlFVnXoSZOUpv2jsbhSsthsnxdEPljKGbqFMduJ', b: 'sha384-BhB53abCTF+CuhEtzX/T52sSuaasKPID0SH+XA5C9FBhsvDQqobqImqpXkDYQQ3w', i: 'sha384-4wcjCD+but85feYW6mLnKEYFu+X/HH0Hx1Aafkf0vdsD0g8W46nNdktupsBMQAd5', j: 'sha384-F0ZzyoRXf+zYqiQ2yjQCl7gxDNaIFpnVy+o118YuVPXyjhQjNQWzQ0LuZ3Apjict' },
  'raleway': { n: 'sha384-1zK2Uc47ILeoP3QQJefFi1Cd/9kEYPqVB51XwZL9hpttbBFMVVmBkGhobtCw3g2O', b: 'sha384-h+xBirCwxjjPLhiQh4cHjzDTZTlnpP7hOirMPq/0kSp6d7DLJNihzflI7OarEYEe', i: 'sha384-izN+JO2V9VtVgEZPiWMwNTrOFzwK808jvnSe520Pz4BMB9RbVdn5SAVtlG/MViiv', j: 'sha384-WicHAPVMXveB9a2fCbce20zWF160bmvbCmv7+xxgWjxR9nbXdTlyWjItEX3QP5wb' },
  'atkinson-hyperlegible': { n: 'sha384-d82v3CO0iYw9HrAAGhnjhNpTraJzcAOaX528zx9uuAYbmPNagi6OGlB5eAr7Y3kL', b: 'sha384-vbWm8A49x/+7WC2O9jr19/cY4lirJQ+BjR+sWSwKYmXlUdcKbGXH/mDZJfXNk1lz', i: 'sha384-vFRt/kLhGzfBCg49rVIHxWg3O9w1AJSbF7jVOv0AgFWY5auSdy+k7TK7sKTzc4Y9', j: 'sha384-TpZLNLetHFo6jIJlQ0NHCOJDhNiJnug+Fx9+exTtZM6hHrtt1A4L5smGtnhNn1K0' },
  'lexend': { n: 'sha384-gUELT+EboNfRirY+B85vkLwC6zhWcZY1B+AQVxbKncbUVZjrDifG9RFfvYwC8zVW', b: 'sha384-fj4sY/3yS9v4AWuo8z8KJCbfvHPBhX5i92edtRp4NPktNd3rz4CyqvoqnuAGi78s' },
  'montserrat': { n: 'sha384-F/ZOGAmx8h6P1gshCb+b8oMXoNnG3ONsMn0AvE3qiqBINP0nhFw91z68UCrz/tz4', b: 'sha384-0T7ThhjvtmvKJ8xh8de7iU1PzFt0jbX8uS+kFey3qn7FrtkOewCE14IvLc0hVA6w', i: 'sha384-GKZP89CvlURtpVKKjUJJ7Hcwz4Hpf0koIXoBLVZVJw7SawuMwabS7PxKqLAnPww0', j: 'sha384-sj+29LRBCRbtXrVZvsPvH+6s8QrO7WVMg+gUpEmkRpoK0QLDajf3ArJpRdnErU5M' },
  'poppins': { n: 'sha384-Yww2BwrpKUJMt9uu44EP1YHEtN1ti2IT4nv3RY8tsPCWMUHAH74JqfkA2xdfRLjZ', b: 'sha384-JJKBiw8kZoR0l1h/RKaao7RGjk1olpieAXKjPueuTtQmUGarOxNQbTeMn68JGt/b', i: 'sha384-sioyMvYOVW/wXQFmS3sU9gKh+WiAEprKk+vn9Pz3q3KmvzUf78XdrZ9otqG1B/e8', j: 'sha384-mqnwik8pY1mdaRKk5JeZ9nV50yIZ+Vsf3+uz9TVNwUiOmw8juZgRkdYl2lOGkNCj' },
  'quicksand': { n: 'sha384-CXESLdPrVLfVzY6k5sfFVrvErVjB2+QS865iLbo715veZZGsbQcdOjvlY+/9Jnnf', b: 'sha384-TKjVJF6OURzzd5peSu6xtJSvOjBQCiMdAKjwjDTKQYJJxACFeZvjQpSsCyB457vU' },
  'josefin-sans': { n: 'sha384-M7GCcLTXGPB4vqCd7MQGusJ8EO79Y7QasJjE3RFvTnUKXmcW8C7f/UE51qa6mCn5', b: 'sha384-V1efrpGNZwICVEHt91mjSCmjVLVk65q1JUvfKlbKA0fKujFAOUotyoFt+/3T075i', i: 'sha384-YfWlST2yF+vvzPjUFkzjKhqLJs09IWr82SZHZmkfFqtWX8Lqm6N9kBs+eVgoekyq', j: 'sha384-m6Bqw8Kc28nuYKvYpwV1NlC2+dsTJcabcPzlWTQqHO97KMdoctaTGmez8H4f+9/A' },
  'oswald': { n: 'sha384-+pLhlE6XkAQWahtxyXjyYbvQvxARtBlRn/jjh4iKZsDX3pTBK5Wf61hLwL1xW7EH', b: 'sha384-hUheEX/Qu61PFWULuFisNAltPg0TW4EcjC39UIi6s8q0vINrLkFZwC0QQrakHeyo' },
  'roboto-condensed': { n: 'sha384-6pecCOCMWNf/ay7KIRzGOoTpa2X2OySjCZAmbGsyLkSb9gF0KuQE3llpXULIstH1', b: 'sha384-VHzZV5GeCoxcrGZSoqx9h4xIXBxA83eM91LKpnXLu+CBevHWmDMzLk6kNOq/UHR3', i: 'sha384-cEIEEwxQmMUi7903cWLMewePlfyRzsQvz2jxXWmYG3MFrpsrkl3avQN55zAAtgVT', j: 'sha384-T6rw5itpwlLHeKm2R/I7DWN1Hm1Lz2E3TKIMetThcgEwDSg5pLP3dJPC19QZOowo' },
  'merriweather': { n: 'sha384-TtVr/36K1kWLWV9fOauxFU/vJZFe+A22h/kXEGy+mZtWuSbht8QYexXRlHBgYH4M', b: 'sha384-1KcI74t1tmBu8NhDXYFiBfYwAr4kQcKK4PiuwXDFS+uh+F0crzn29pildt9spfTh', i: 'sha384-HC65Ayr64zx/yGyufGylgFgT99aJ61JajCbsXCe2wctkOsfw66Lcz4pyD5e91H/S', j: 'sha384-SZgFG3Dhu9brB9szrplb6ECeP+ow/LUu61CfF6os6eFFwbjslqeygDnshtEz/Jlx' },
  'lora': { n: 'sha384-ZeATdvhXnfG16ihfelHbbRZvWKlrOZYOdwLh7C2SVaCcd0Tr9MTYgG5Sjixi+jJt', b: 'sha384-6OiznxjRYMPMlU9fdb/wJR+aPURNY66knA4aus7I7naV5bvM3Yf23eqdX9QlsjJv', i: 'sha384-GglcWwLTdCy2e6+ut35gUE9/igSQH4Po0+HOwD4oBmNdz0y9jQwwOpzKEIGBnXnQ', j: 'sha384-UtRpHAr9lX2tz4HLTjQK8I9khPP54uZ9fYQCDkiD3A5XYVroSr5BCc0cCeobubNl' },
  'libre-baskerville': { n: 'sha384-yavFHLABx/9t8PlRF2km2EwH/uFfI07Q4Xsa+lB+uAaLv0yFhko7tujEOVwRP6YA', b: 'sha384-IpRz55EOVOj6I6cyGjfS3fPuvUz6aV5uV7RBJZWLtZSn2QSJu99Zi6IM3ogFa1Tl', i: 'sha384-f1dftkYdnTkySKAYXsDaI6AzfSDXEJd7Pszkm0rDB4owW5w7ZKwHMP1DAwsKMdgH', j: 'sha384-oGzQ0Q87SYNXQoI4oMaYCZll5NC8FaaCTiGjHzzP+8ElLPukjHmqwx8j6XLn7Vs2' },
  'playfair-display': { n: 'sha384-EkGu7W9U+uFe+HHRy8O7CBRT5A42C0qP9cYOKEW5nAdf+7EksctLVEvvZr2mQlrl', b: 'sha384-nucFrFWuOnkw3d02+GUixbUysc+IKTBBXlzZikJi4eLRv4KLzyWcxvJ7szmTQ2oz', i: 'sha384-/tSHDGJidfh4L4fosITxi4OOc9WMdaSFo3HVjmrOKYdszJwhCgpRigDKiNGq1ocS', j: 'sha384-jBWYgiXWgVSqolqAsBbQ/SZuCo4hCRofjRyaOzHQvglsZXAYR2qA0kcXfg7nYkiS' },
  'eb-garamond': { n: 'sha384-mx8MUx+tzRjJ4R6q8pY+NT6d7wH6XTiqiwmpMJYF1hetyNdQAeUsXk9LSRxDhXG8', b: 'sha384-+yf3mNWR/R7PVUJ6Mu4G72+lL5Ji9blQ5XvN3ic4RwlaRPwVC0ifnu4TQelteawN', i: 'sha384-QEULsw7W1/b+S7bLtihKvjdRlEYMT49gvm50qHcd39qCtrQnDSu4iRedQNfkIXtw', j: 'sha384-zIOTSwvzAqccrcBEwIx2iCav5KPl8Egb63dWW+Cdvqw14AoCcURtz+t9bzHG4TF+' },
  'cormorant-garamond': { n: 'sha384-vxDB5scNrn/VC859BGU3hHf/Y3fB355QQGhshqgHM+/YO3sUGG+uEbnQIBAXvqzP', b: 'sha384-VGTiiZu/j21vrfz/SEFkJA9fl4Vv2NT8Z+gzqrSWlJExB4iJ/PIsNOuKQVT6aP4B', i: 'sha384-hHgf99u9wvjLGGoffQaYT1E6NCH9oKFN3bU4TnI5XdmZikQTyJZRPPZmGgS4M1V4', j: 'sha384-r6QewQACmv/HyzRCrWWUAgnKaAd0rqMaxSHQp9p5647Up+Iy/YNIlgZteEBVBjc1' },
  'roboto-slab': { n: 'sha384-E9+BhR/7WwHsvcLEdvFZqHFi9I+6hRVPTh2GJ97z3wyvB22NY+jHi2gy+aV153h/', b: 'sha384-jLPaWD3mUeKLxIkYyc6bBOmEi4Vzdo1H5zZqYaxlCSGPGk4DMwhyf6Z3CTWL2XL6' },
  'comic-neue': { n: 'sha384-93S60AW7UZhzZxDBUR1RyAq8mwFHs3VmJiLcITu7JYsKv+HkPuy1+SvjPH2NCAyL', b: 'sha384-bpu47WwiCNJIngpdgCruCbEeuteI68jUszdw1GyqnVbBUuQNdFPmc0bF0mDhedFh', i: 'sha384-jTpwDqUK485CyJe94a2lbLrkgtGefl0c1jkHSEYpr2Ve6Gy5m644IzrVbVHqWBB6', j: 'sha384-CNbUCs+CVV3oZ4JOAnQjc7GliMBpC0qPuzigTg4C5aPwbKCxMbl8SDS8UyHvErhE' },
  'jetbrains-mono': { n: 'sha384-1CUFiITvZLNauEQJOeFBLZzcxV2YLQP/Hc/2n36BQE6G59ubCzUM3hKEHrhVBn15', b: 'sha384-hCaRk6EnQd4DdFVvzia6uKP6/hnH91eIBjvx7Cke/jRee/U3h1+twY4NZYdTGi0b', i: 'sha384-hnQjvI5kobtfgCft/YU/MPv1P3t6hx2SPkWJsf2rqrjsqazxzLnne5WkmpOon6Dq', j: 'sha384-7ufmz+2THx98JGHFx6fnNuNjSCf667QVxDZStLQQdqZd/0FedMSeNH9zUP1x1GdO' },
});
export const urlOf = (id, style) => `${BASE}${id}@${VERSION}/files/${id}-latin-${FILES[style]}.woff`;
const base64 = bytes => btoa(String.fromCharCode(...bytes));

// -> Map(graisse -> octets du fichier WOFF). Une seule graisse absente ou changée, et la police entière est refusée.
export async function fetchFont(id) {
  const styles = [...FREE[id].styles];
  const files = await Promise.all(styles.map(async style => {
    const answer = await fetch(urlOf(id, style), { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!answer.ok) throw new Error(`police ${id} : ${answer.status}`);
    const bytes = new Uint8Array(await answer.arrayBuffer());
    if (`sha384-${base64(new Uint8Array(await crypto.subtle.digest('SHA-384', bytes)))}` !== HASHES[id][style]) throw new Error(`police ${id} : empreinte`);
    return bytes;
  }));
  return new Map(styles.map((s, i) => [s, files[i]]));
}
