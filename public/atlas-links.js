/* Fixed developer contacts verified at https://csl.by/contacts/ on 2026-12-06. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AtlasLinks=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const developer=Object.freeze({name:'CSL.by — Компьютерная безопасность',website:'https://csl.by/',contacts:'https://csl.by/contacts/',phone:'+375 29 337 14 12',phoneURL:'tel:+375293371412',email:'info@csl.by',emailURL:'mailto:info@csl.by'});
  function googleMapsURL(latitude,longitude){
    if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)return null;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`;
  }
  function allowedExternal(value){
    if(typeof value!=='string'||value.length>500)return false;
    if([developer.website,developer.contacts,developer.phoneURL,developer.emailURL].includes(value))return true;
    try{const url=new URL(value),parts=url.searchParams.get('query')?.split(',');if(!parts||parts.length!==2||parts.some(p=>!p||!Number.isFinite(Number(p))))return false;return googleMapsURL(Number(parts[0]),Number(parts[1]))===value;}catch{return false;}
  }
  return {developer,googleMapsURL,allowedExternal};
});
