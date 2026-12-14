// Yetki yok sayfası (#/403). Router yetkisiz rotada dashboard'a yönlendirir; bu sayfa doğrudan bağlantı ve örnekler içindir.
import { forbiddenView } from '../ui/error.js';

export default function render({ container }) {
    container.append(forbiddenView());
}
