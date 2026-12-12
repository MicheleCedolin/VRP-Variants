// Anonymous page-view count for the static pages (Learn, Privacy); see count.js and privacy.html.
import "./offline.js";
import { count } from "./count.js";

count(location.pathname, true);
